'use client';

import { useMemo, useState } from 'react';
import { useApplications } from '@/hooks/useApplications';
import { useJudgments } from '@/hooks/useJudgments';
import { useSeenOffers } from '@/hooks/useSeenOffers';
import { defaultMix, type Mix, rescore } from '@/lib/scoring';
import { describeExcluded, relevant, shortlisted } from '@/lib/shortlist';
import type { Analysis, Tracking } from '@/lib/types';

/**
 * The analysis as every screen reads it: offers re-scored under the mixer, limited to those
 * that concern the person, best first; and what is known about each beyond its score (worth
 * applying to, new, followed, judged).
 *
 * The API sends every signal of every offer, so re-weighting is done here without a request.
 */
export function useRanking(raw: Analysis | null) {
  // The mix set on the faders, kept only for the analysis it was set on.
  const [mixState, setMixState] = useState<{ analysis: Analysis; mix: Mix } | null>(null);
  const baseMix = useMemo(() => (raw ? defaultMix(raw.weights) : null), [raw]);
  const mix = mixState && mixState.analysis === raw ? mixState.mix : baseMix;

  const analysis = useMemo(() => {
    if (!raw || !mix) return raw;
    const left = describeExcluded(raw.excluded);
    const scored = rescore(raw.matches, mix, raw.weights);
    const shown = relevant(scored, raw.domain.domain);
    return {
      ...raw,
      matches: shown,
      // Nothing to show because of the filters, not because of the CV: say which ones.
      message:
        raw.matches.length === 0 && left
          ? `Parmi les offres disponibles : ${left}. Élargissez ce que vous cherchez dans votre profil, ou activez une source qui le couvre.`
          : raw.message,
    };
  }, [raw, mix]);

  const fresh = useSeenOffers(raw);
  const { applications, setStatus } = useApplications();
  const { judged, judge, exportFile } = useJudgments(raw);
  const tracking = useMemo<Tracking>(
    () => ({
      shortlisted: analysis ? shortlisted(analysis.matches, analysis.shortlist, analysis.domain.domain) : new Set<string>(),
      fresh,
      applications,
      onStatus: setStatus,
      judged,
      onJudge: judge,
      onExportJudgments: exportFile,
    }),
    [analysis, fresh, applications, setStatus, judged, judge, exportFile],
  );

  const setMix = (next: Mix) => {
    if (raw) setMixState({ analysis: raw, mix: next });
  };

  return { analysis, mix, baseMix, setMix, tracking };
}
