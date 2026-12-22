"""Skill taxonomy and extraction.

Skills are matched as whole phrases against accent-folded text, through a canonical name and
its French/English aliases. The taxonomy below is completed at start-up with every
``required_skills`` entry found in the internship database, so a skill requested by an offer
can always be recognised in a CV.
"""

import re
from collections.abc import Iterable

from pathfinder.text import fold

# canonical name -> aliases (matched case-insensitively, accents ignored)
TAXONOMY: dict[str, tuple[str, ...]] = {
    # Languages
    "Python": (),
    "SQL": (),
    "NoSQL": (),
    "Java": (),
    "JavaScript": ("js",),
    "TypeScript": (),
    "C++": ("cpp",),
    "C#": ("csharp",),
    "Rust": (),
    "Scala": (),
    "Kotlin": (),
    "Swift": (),
    "PHP": (),
    "Ruby": (),
    "Bash": ("shell", "scripting shell"),
    "PowerShell": (),
    "MATLAB": (),
    "HTML": (),
    "CSS": (),
    "Go": ("golang",),
    # Data & AI
    "Machine Learning": ("ml", "apprentissage automatique", "apprentissage machine"),
    "Deep Learning": ("apprentissage profond",),
    "NLP": (
        "natural language processing",
        "traitement du langage naturel",
        "traitement automatique du langage",
    ),
    "Computer Vision": ("vision par ordinateur",),
    "LLMs": ("llm", "large language models", "generative ai", "genai", "ia generative"),
    "RAG": ("retrieval augmented generation", "retrieval-augmented generation"),
    "Embeddings": ("embedding",),
    "Transformers": ("transformer", "vision transformers", "vision transformer"),
    "AI Agents": (
        "agents ia",
        "agent ia",
        "agentic",
        "agentique",
        "agents specialises",
        "specialized agents",
        "multi-agents",
    ),
    "Synthetic Data": ("donnees synthetiques", "images synthetiques", "synthetic images"),
    "Semantic Search": ("recherche semantique",),
    "Image Classification": ("classification d'images",),
    "Object Detection": ("detection d'objets",),
    "Prompt Engineering": (),
    "Domain-Driven Design": ("domain driven design", "bounded context", "bounded contexts"),
    "Hexagonal Architecture": ("architecture hexagonale", "ports and adapters"),
    "AI": ("intelligence artificielle", "artificial intelligence"),
    "Data Science": (),
    "Data Analysis": ("analyse de donnees", "analyse des donnees", "data analytics"),
    "Data Visualization": ("visualisation de donnees", "visualisation des donnees", "dataviz"),
    "Data Engineering": ("ingenierie des donnees", "ingenierie de donnees"),
    "Data Mining": (),
    "Statistics": ("statistiques", "statistique", "analyse statistique", "statistical analysis"),
    "Mathematics": ("mathematiques", "maths"),
    "Big Data": (),
    "ETL": (),
    "Business Intelligence": ("informatique decisionnelle",),
    "Time Series": ("series temporelles",),
    "Pandas": (),
    "NumPy": (),
    "scikit-learn": ("sklearn", "scikit learn"),
    "TensorFlow": (),
    "PyTorch": (),
    "Keras": (),
    "XGBoost": (),
    "Spark": ("pyspark", "apache spark"),
    "Hadoop": (),
    "Kafka": (),
    "Airflow": (),
    "dbt": (),
    "Tableau": (),
    "Power BI": ("powerbi",),
    "Excel": (),
    "MLOps": (),
    "MLflow": (),
    "Hugging Face": ("huggingface",),
    "OpenCV": (),
    "NLTK": (),
    "spaCy": (),
    "Jupyter": (),
    "Snowflake": (),
    "BigQuery": (),
    "Databricks": (),
    # Databases
    "PostgreSQL": ("postgres",),
    "MySQL": (),
    "MongoDB": (),
    "Redis": (),
    "Elasticsearch": (),
    # Software engineering
    "React": ("react.js", "reactjs"),
    "React Native": (),
    "Angular": (),
    "Vue.js": ("vuejs",),
    "Next.js": ("nextjs",),
    "Node.js": ("nodejs",),
    "Django": (),
    "Flask": (),
    "FastAPI": (),
    "Spring": ("spring boot",),
    ".NET": ("dotnet",),
    "GraphQL": (),
    "API Development": ("developpement d'api", "api rest", "rest api", "restful", "api"),
    "Microservices": (),
    "Git": ("github", "gitlab"),
    "Docker": (),
    "Kubernetes": ("k8s",),
    "CI/CD": ("ci cd", "integration continue", "gitlab ci", "github actions", "jenkins"),
    "DevOps": (),
    "Terraform": (),
    "Ansible": (),
    "Linux": (),
    "Cloud Computing": ("cloud",),
    "AWS": ("amazon web services",),
    "Azure": (),
    "GCP": ("google cloud",),
    "Agile": ("scrum", "methodes agiles", "agilite"),
    "Unit Testing": ("tests unitaires", "pytest", "junit"),
    "Embedded Systems": ("systemes embarques",),
    "Android": (),
    "iOS": (),
    "Flutter": (),
    # Cybersecurity
    "Cybersecurity": (
        "cybersecurite",
        "securite informatique",
        "securite des systemes d'information",
        "information security",
        "infosec",
    ),
    "Pentest": (
        "pentesting",
        "penetration testing",
        "tests d'intrusion",
        "test d'intrusion",
        "ethical hacking",
    ),
    "Network Security": ("securite reseau", "securite des reseaux"),
    "Cloud Security": ("securite cloud", "securite du cloud"),
    "SIEM": ("splunk", "qradar"),
    "Cryptography": ("cryptographie", "chiffrement"),
    "Forensics": ("forensic", "investigation numerique"),
    "Malware Analysis": ("analyse de malware", "analyse de malwares", "reverse engineering"),
    "Risk Management": (
        "gestion des risques",
        "risk analysis",
        "analyse de risques",
        "analyse des risques",
    ),
    "ISO 27001": ("iso27001",),
    "Compliance": ("conformite", "rgpd", "gdpr"),
    "Firewall": ("pare-feu", "firewalls"),
    "OSCP": (),
    "Kali Linux": ("kali",),
    "Metasploit": (),
    "Burp Suite": ("burp",),
    "Wireshark": (),
    "Nmap": (),
    "OWASP": (),
    "Incident Response": ("reponse a incident", "reponse aux incidents"),
    "Threat Intelligence": ("threat hunting",),
    "Vulnerability Management": ("gestion des vulnerabilites", "analyse de vulnerabilites"),
    "Networking": ("tcp/ip", "reseaux informatiques"),
    "Active Directory": (),
    # Transversal
    "Project Management": ("gestion de projet", "gestion de projets"),
    "Teamwork": ("travail en equipe", "esprit d'equipe"),
    "English": ("anglais",),
}

# Acronyms and one-letter names that are ordinary words once lowercased ("ai" = "j'ai",
# "soc." = "société"): matched on the raw text, exact case.
CASE_SENSITIVE: dict[str, tuple[str, ...]] = {
    "AI": ("AI", "IA"),
    "Business Intelligence": ("BI",),
    "SOC": ("SOC",),
    "IAM": ("IAM",),
    "SAS": ("SAS",),
    "API Development": ("REST",),
    "Domain-Driven Design": ("DDD",),
    "MCP": ("MCP",),
    "CNN": ("CNN",),
    "RAG": ("RAG",),
}

# Single-word ESCO labels that are also everyday words or clash with another skill: a CV that
# says "open source" or "a blank canvas" must not be credited with a product.
AMBIGUOUS_VOCABULARY = frozenset(
    "absorb assembly canvas chef eclipse salt scratch source shiva unity puppet pascal ml rage "
    "spark frostbite database algorithms sensors electronics digitization".split()
)


def load_vocabulary(path) -> list[dict]:
    """Extra skills from a file: ``{"skills": [{"name", "aliases"}]}``. Empty when absent."""
    import json

    try:
        entries = json.loads(path.read_text(encoding="utf-8"))["skills"]
    except (OSError, ValueError, KeyError, TypeError):
        return []
    return [e for e in entries if isinstance(e, dict) and e.get("name")]


# What knowing one skill says about another: someone who builds RAG pipelines works with LLMs
# even if the CV never writes the word. Only the nearby, safe steps are listed; an implied
# skill is shown as "close to what you do", never as something the CV states.
IMPLIES: dict[str, tuple[str, ...]] = {
    "RAG": ("LLMs", "NLP", "Embeddings", "Semantic Search"),
    "AI Agents": ("LLMs",),
    "MCP": ("LLMs", "AI Agents"),
    "Prompt Engineering": ("LLMs",),
    "LLMs": ("NLP", "Deep Learning"),
    "Embeddings": ("NLP", "Machine Learning"),
    "Semantic Search": ("NLP", "Embeddings"),
    "Transformers": ("Deep Learning",),
    "CNN": ("Deep Learning", "Computer Vision"),
    "Image Classification": ("Computer Vision", "Deep Learning"),
    "Object Detection": ("Computer Vision", "Deep Learning"),
    "Computer Vision": ("Deep Learning",),
    "NLP": ("Machine Learning",),
    "Deep Learning": ("Machine Learning", "AI"),
    "Machine Learning": ("AI", "Data Science"),
    "TensorFlow": ("Deep Learning", "Python"),
    "PyTorch": ("Deep Learning", "Python"),
    "Keras": ("Deep Learning", "Python"),
    "scikit-learn": ("Machine Learning", "Python"),
    "Pandas": ("Python", "Data Analysis"),
    "NumPy": ("Python",),
    "Data Science": ("Data Analysis", "Statistics"),
    "React": ("JavaScript", "HTML", "CSS"),
    "TypeScript": ("JavaScript",),
    "Kubernetes": ("Docker",),
    "Hexagonal Architecture": ("Domain-Driven Design",),
}


def implied_skills(owned: Iterable[str]) -> dict[str, str]:
    """Skills that follow from the ones a CV states: ``{implied skill: the stated skill it comes from}``.

    Two steps at most (RAG → LLMs → NLP), and never a skill the CV already states.
    """
    stated = list(dict.fromkeys(owned))
    found: dict[str, str] = {}
    frontier = [(skill, skill) for skill in stated]
    for _ in range(2):
        reached = []
        for skill, origin in frontier:
            for target in IMPLIES.get(skill, ()):
                if target not in stated and target not in found:
                    found[target] = origin
                    reached.append((target, origin))
        frontier = reached
    return found


# One-letter languages need a list-like context ("Python, R, SQL") to count.
SINGLE_LETTER = {"R": "R", "C": "C"}

_BOUNDARY_BEFORE = r"(?<![a-z0-9+#])"
_BOUNDARY_AFTER = r"(?![a-z0-9+#])"
_LIST_SEPARATORS_BEFORE = ",;/(|:•·-"
_LIST_SEPARATORS_AFTER = ",;/)|"


class SkillExtractor:
    """Finds taxonomy skills in free text and canonicalises skill labels."""

    def __init__(self, extra_skills: Iterable[str] = (), vocabulary: Iterable[dict] = ()) -> None:
        self._case_sensitive = {
            alias: name for name, aliases in CASE_SENSITIVE.items() for alias in aliases
        }
        # Forms that only count in exact case never enter the case-insensitive table.
        reserved = {fold(a) for a in (*self._case_sensitive, *SINGLE_LETTER)}
        self._alias_to_name: dict[str, str] = {}
        for name, aliases in TAXONOMY.items():
            for alias in (name, *aliases):
                if fold(alias) not in reserved:
                    self._alias_to_name.setdefault(fold(alias), name)
        for label in extra_skills:
            key = fold(label).strip()
            if key and key not in self._alias_to_name and key not in reserved:
                self._alias_to_name[key] = label.strip()
        # A wider vocabulary (ESCO). The hand-written taxonomy wins on a clash. A one-word
        # label only counts as written ("Sass", not "sass"): many are also ordinary words.
        for entry in vocabulary:
            name = str(entry["name"]).strip()
            known = self._alias_to_name.get(fold(name))
            for form in (name, *entry.get("aliases", ())):
                form = str(form).strip()
                key = fold(form)
                if not key or key in AMBIGUOUS_VOCABULARY or key in reserved:
                    continue
                if key in self._alias_to_name or form in self._case_sensitive:
                    continue
                if " " in form or "-" in form:
                    self._alias_to_name[key] = known or name
                elif len(form) >= 3 and not form.islower():
                    self._case_sensitive[form] = known or name

        aliases = sorted(self._alias_to_name, key=len, reverse=True)
        body = "|".join(re.escape(a) for a in aliases)
        self._pattern = re.compile(f"{_BOUNDARY_BEFORE}(?:{body})s?{_BOUNDARY_AFTER}")
        cs_body = "|".join(
            re.escape(a) for a in sorted(self._case_sensitive, key=len, reverse=True)
        )
        # "Power BI" is its own skill, not a mention of Business Intelligence.
        self._cs_pattern = re.compile(rf"(?<![\w+#&-])(?<!Power )(?:{cs_body})(?![\w+#&-])")
        self._letter_pattern = re.compile(r"(?<![\w+#&.'’-])[RC](?![\w+#&.'’-])")

    def canonical(self, label: str) -> str:
        """Canonical name of a skill label ("sklearn" -> "scikit-learn")."""
        label = label.strip()
        if label.upper() in self._case_sensitive:
            return self._case_sensitive[label.upper()]
        if label.upper() in SINGLE_LETTER:
            return label.upper()
        key = fold(label)
        return self._alias_to_name.get(key) or self._alias_to_name.get(key.rstrip("s"), label)

    def extract(self, text: str) -> list[str]:
        """Skills mentioned in ``text``, in order of first appearance."""
        hits: list[tuple[int, str]] = []
        for m in self._pattern.finditer(fold(text)):
            matched = m.group(0)
            name = self._alias_to_name.get(matched) or self._alias_to_name[matched[:-1]]
            hits.append((m.start(), name))
        for m in self._cs_pattern.finditer(text):
            hits.append((m.start(), self._case_sensitive[m.group(0)]))
        for m in self._letter_pattern.finditer(text):
            if self._in_list_context(text, m.start(), m.end()):
                hits.append((m.start(), m.group(0)))

        seen: set[str] = set()
        ordered: list[str] = []
        for _, name in sorted(hits):
            if name not in seen:
                seen.add(name)
                ordered.append(name)
        return ordered

    @staticmethod
    def _in_list_context(text: str, start: int, end: int) -> bool:
        line_start = text.rfind("\n", 0, start) + 1
        line_end = text.find("\n", end)
        before = text[line_start:start].rstrip()
        after = text[end : line_end if line_end != -1 else len(text)].lstrip()
        if after[:1] in _LIST_SEPARATORS_AFTER and after:
            return True
        return bool(before) and before[-1] in _LIST_SEPARATORS_BEFORE
