import React from 'react';
import type { LucideIcon, LucideProps } from 'lucide-react';

/**
 * A plane and a car on either side of a line, for travel by air and land. Two pictures
 * in one need more room, so it is solid, and larger than the other icons.
 */
const AirLandIcon = React.forwardRef<SVGSVGElement, LucideProps>(function AirLandIcon(
  { className = '' },
  ref
) {
  return (
    <svg
      ref={ref}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden
      className={`scale-[1.4] ${className}`}
    >
      <path
        d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"
        transform="translate(-2 -1.9) scale(.7)"
      />
      <path
        d="M22.8 1.2 1.2 22.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinecap="round"
        opacity=".5"
      />
      {/* Its window and lights are holes. */}
      <path
        fillRule="evenodd"
        d="M2.5 6.5 5 1.2A2.2 2.2 0 0 1 7 0h8a2.2 2.2 0 0 1 2 1.200l2.5 5.300A2.5 2.5 0 0 1 21 8.700V14a1 1 0 0 1-1 1h-1.500a1 1 0 0 1-1-1v-1h-13v1a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V8.700a2.5 2.5 0 0 1 1.5-2.200ZM5 6.200h12l-1.8-3.800H6.800ZM3.8 9.600a1.4 1.4 0 1 0 2.8 0 1.4 1.4 0 1 0-2.8 0ZM15.4 9.600a1.4 1.4 0 1 0 2.8 0 1.4 1.4 0 1 0-2.8 0Z"
        transform="translate(9.4 13.4) scale(.69)"
      />
    </svg>
  );
}) as LucideIcon;

export default AirLandIcon;
