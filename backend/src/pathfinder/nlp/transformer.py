"""Small transformer encoder with a masked-language-model head and a classification head."""

import math
from dataclasses import asdict, dataclass
from pathlib import Path

import torch
from torch import nn


@dataclass
class EncoderConfig:
    vocab_size: int
    num_classes: int = 4
    d_model: int = 128
    n_heads: int = 4
    n_layers: int = 3
    d_ff: int = 384
    dropout: float = 0.1
    max_len: int = 512
    pad_id: int = 0


def sinusoidal_positions(max_len: int, d_model: int) -> torch.Tensor:
    position = torch.arange(max_len, dtype=torch.float).unsqueeze(1)
    div_term = torch.exp(torch.arange(0, d_model, 2).float() * (-math.log(10000.0) / d_model))
    table = torch.zeros(max_len, d_model)
    table[:, 0::2] = torch.sin(position * div_term)
    table[:, 1::2] = torch.cos(position * div_term)
    return table


class TextEncoder(nn.Module):
    def __init__(self, config: EncoderConfig) -> None:
        super().__init__()
        self.config = config
        self.embedding = nn.Embedding(config.vocab_size, config.d_model, padding_idx=config.pad_id)
        self.register_buffer(
            "positions", sinusoidal_positions(config.max_len, config.d_model), persistent=False
        )
        self.dropout = nn.Dropout(config.dropout)
        layer = nn.TransformerEncoderLayer(
            d_model=config.d_model,
            nhead=config.n_heads,
            dim_feedforward=config.d_ff,
            dropout=config.dropout,
            activation="gelu",
            batch_first=True,
            norm_first=True,
        )
        self.encoder = nn.TransformerEncoder(layer, config.n_layers, enable_nested_tensor=False)
        self.final_norm = nn.LayerNorm(config.d_model)

        self.mlm_transform = nn.Sequential(
            nn.Linear(config.d_model, config.d_model), nn.GELU(), nn.LayerNorm(config.d_model)
        )
        # The output projection shares the embedding matrix (weight tying).
        self.mlm_bias = nn.Parameter(torch.zeros(config.vocab_size))
        self.classifier = nn.Linear(config.d_model, config.num_classes)
        # Scaled by sqrt(d_model) in `encode`, so token and positional signals have the same magnitude.
        nn.init.normal_(self.embedding.weight, std=config.d_model**-0.5)
        with torch.no_grad():
            self.embedding.weight[config.pad_id].zero_()

    def encode(self, input_ids: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        """Returns hidden states and the padding mask (True where padded)."""
        padding = input_ids == self.config.pad_id
        x = self.embedding(input_ids) * math.sqrt(self.config.d_model)
        x = self.dropout(x + self.positions[: input_ids.size(1)])
        hidden = self.encoder(x, src_key_padding_mask=padding)
        return self.final_norm(hidden), padding

    def forward_mlm(self, input_ids: torch.Tensor) -> torch.Tensor:
        hidden, _ = self.encode(input_ids)
        return self.mlm_transform(hidden) @ self.embedding.weight.T + self.mlm_bias

    def forward_classify(self, input_ids: torch.Tensor) -> torch.Tensor:
        hidden, padding = self.encode(input_ids)
        keep = (~padding).unsqueeze(-1).to(hidden.dtype)
        pooled = (hidden * keep).sum(dim=1) / keep.sum(dim=1).clamp(min=1.0)
        return self.classifier(self.dropout(pooled))

    # ------------------------------------------------------------------ persistence
    def save(self, path: str | Path, **extra: object) -> None:
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        state = {k: v.cpu() for k, v in self.state_dict().items()}
        torch.save({"config": asdict(self.config), "state_dict": state, **extra}, path)

    @classmethod
    def load(
        cls, path: str | Path, device: str | torch.device = "cpu"
    ) -> tuple["TextEncoder", dict]:
        checkpoint = torch.load(path, map_location="cpu", weights_only=True)
        model = cls(EncoderConfig(**checkpoint["config"]))
        model.load_state_dict(checkpoint["state_dict"])
        return model.to(device).eval(), checkpoint


def pad_batch(sequences: list[list[int]], pad_id: int = 0) -> torch.Tensor:
    width = max(len(s) for s in sequences)
    return torch.tensor([s + [pad_id] * (width - len(s)) for s in sequences], dtype=torch.long)


def best_device() -> torch.device:
    if torch.cuda.is_available():
        return torch.device("cuda")
    if torch.backends.mps.is_available():
        return torch.device("mps")
    return torch.device("cpu")
