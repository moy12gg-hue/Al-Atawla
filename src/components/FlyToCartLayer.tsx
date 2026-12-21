import React from 'react';
import { motion } from 'framer-motion';

export interface FlyingCartItem {
  id: string;
  imageUrl: string;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
}

interface FlyToCartLayerProps {
  items: FlyingCartItem[];
  onLand: (id: string) => void;
}

const THUMB_SIZE = 56;

export const FlyToCartLayer: React.FC<FlyToCartLayerProps> = ({ items, onLand }) => {
  if (items.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-[70] overflow-hidden" aria-hidden="true">
      {items.map((fly) => {
        const half = THUMB_SIZE / 2;
        const startLeft = fly.startX - half;
        const startTop = fly.startY - half;
        const targetLeft = fly.targetX - half;
        const targetTop = fly.targetY - half;
        const midX = (startLeft + targetLeft) / 2;
        const arcLift = Math.max(85, Math.min(150, Math.abs(targetTop - startTop) * 0.4 + 85));
        const midY = Math.max(16, Math.min(startTop, targetTop) - arcLift);
        const dir = targetLeft >= startLeft ? 1 : -1;

        return (
          <motion.div
            key={fly.id}
            initial={{
              x: startLeft,
              y: startTop,
              scale: 1,
              rotate: 0,
              opacity: 1,
            }}
            animate={{
              x: [startLeft, midX, targetLeft],
              y: [startTop, midY, targetTop],
              scale: [1, 0.9, 0.2],
              rotate: [0, dir * 24, dir * 56],
              opacity: [1, 1, 0.8],
            }}
            transition={{
              duration: 0.68,
              times: [0, 0.42, 1],
              ease: [0.22, 0.61, 0.36, 1],
            }}
            onAnimationComplete={() => onLand(fly.id)}
            style={{ width: THUMB_SIZE, height: THUMB_SIZE }}
            className="fixed left-0 top-0 overflow-hidden rounded-full border-2 border-[#F2D675] bg-[#181612] shadow-[0_10px_28px_rgba(212,175,55,0.6)] will-change-transform"
          >
            <img
              src={fly.imageUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </motion.div>
        );
      })}
    </div>
  );
};
