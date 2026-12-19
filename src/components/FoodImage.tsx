import React, { useEffect, useState } from 'react';
import { UtensilsCrossed } from 'lucide-react';

interface FoodImageProps {
  src: string;
  alt: string;
  className?: string;
  aspectClass?: string;
  priority?: boolean;
}

export const FoodImage: React.FC<FoodImageProps> = ({
  src,
  alt,
  className = '',
  aspectClass = 'aspect-[4/3]',
  priority = false,
}) => {
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    setErrored(false);
  }, [src]);

  return (
    <div className={`relative overflow-hidden bg-[#181612] ${aspectClass} ${className}`}>
      {!errored && src ? (
        <img
          src={src}
          alt={alt}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setErrored(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#191713] via-[#12110E] to-[#0B0A09] p-2 text-center">
          <UtensilsCrossed className="h-5 w-5 text-[#D4AF37]/60 mb-1" strokeWidth={1.5} />
          <span className="text-[10px] text-[#F5F2EA]/65 line-clamp-2 max-w-[14ch]">{alt}</span>
        </div>
      )}
    </div>
  );
};
