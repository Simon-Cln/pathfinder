'use client';

import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

interface StatCardProps {
  icon: ReactNode;
  value: string;
  label: string;
  caption: string;
  /** 0-100: draws a thin gauge along the bottom edge. */
  progress?: number | null;
  delay?: number;
}

export default function StatCard({ icon, value, label, caption, progress, delay = 0 }: StatCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.35 }}
      className="stat-card"
    >
      <div className="stat-icon">{icon}</div>
      <div>
        <p className="stat-number numeric">{value}</p>
        <p className="stat-title">{label}</p>
        <span className="stat-caption">{caption}</span>
      </div>
      {progress !== undefined && (
        <div className="stat-progress" aria-hidden="true">
          <span style={{ width: `${progress ?? 0}%` }} />
        </div>
      )}
    </motion.div>
  );
}
