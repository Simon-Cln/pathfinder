'use client';

import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

interface StatCardProps {
  icon: ReactNode;
  value: string;
  label: string;
  caption: string;
  delay?: number;
}

export default function StatCard({ icon, value, label, caption, delay = 0 }: StatCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      className="stat-card"
    >
      <div className="stat-icon bg-[--accent-light] text-[--accent]">{icon}</div>
      <div>
        <p className="stat-number">{value}</p>
        <p className="stat-title">{label}</p>
        <span className="stat-caption">{caption}</span>
      </div>
    </motion.div>
  );
}
