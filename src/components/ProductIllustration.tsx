import React from 'react';
import { ProductCategory } from '../types/pos';

interface ProductIllustrationProps {
  illustrationKey: string;
  category: Exclude<ProductCategory, ProductCategory.ALL>;
  name: string;
}

/**
 * Ilustrasi SVG hangat bergaya artisan cafe untuk produk tanpa foto studio
 * sekaligus fallback anti-broken-image.
 */
export const ProductIllustration: React.FC<ProductIllustrationProps> = ({
  illustrationKey,
  category,
}) => {
  const paletteByCategory: Record<
    Exclude<ProductCategory, ProductCategory.ALL>,
    { bg: string; accent: string; secondary: string }
  > = {
    [ProductCategory.COFFEE]: {
      bg: '#EFE0CE',
      accent: '#6F4E37',
      secondary: '#A67B5B',
    },
    [ProductCategory.NON_COFFEE]: {
      bg: '#E8EDE0',
      accent: '#6E8254',
      secondary: '#D97B66',
    },
    [ProductCategory.SNACK]: {
      bg: '#F4E5CE',
      accent: '#C68B45',
      secondary: '#8C5828',
    },
    [ProductCategory.DESSERT]: {
      bg: '#F2DFD3',
      accent: '#7A493A',
      secondary: '#D9A066',
    },
  };

  const p = paletteByCategory[category];

  const renderArtwork = () => {
    switch (illustrationKey) {
      case 'espresso':
        return (
          <g>
            <ellipse cx="60" cy="68" rx="28" ry="6" fill="#D5BEA4" />
            <path d="M40 40H74L70 64C69.5 66.5 67 68 64 68H50C47 68 44.5 66.5 44 64L40 40Z" fill="#FFFBF5" stroke="#6F4E37" strokeWidth="2.5" />
            <path d="M74 44H79C82.5 44 85 46.5 85 50C85 53.5 82.5 56 79 56H72.5" stroke="#6F4E37" strokeWidth="2.5" fill="none" />
            <ellipse cx="57" cy="40" rx="17" ry="4" fill="#4A2E1B" />
            <path d="M51 28C51 24 54 24 54 20M61 27C61 23 64 23 64 19" stroke="#A67B5B" strokeWidth="2" strokeLinecap="round" />
          </g>
        );
      case 'americano':
      case 'kopi_susu':
      case 'caramel_macchiato':
        return (
          <g>
            <ellipse cx="60" cy="76" rx="24" ry="5" fill="#D5BEA4" />
            <path d="M42 26H78L73 74H47L42 26Z" fill="#FFFBF5" fillOpacity="0.85" stroke="#6F4E37" strokeWidth="2.2" />
            <path d="M44 40H76L73 73H47L44 40Z" fill={illustrationKey === 'americano' ? '#3E2723' : '#C9986B'} />
            {illustrationKey !== 'americano' && (
              <path d="M45 55C53 50 64 60 74.5 54L73 73H47L45 55Z" fill="#6F4E37" />
            )}
            <rect x="49" y="34" width="9" height="9" rx="2" fill="#FFFBF5" fillOpacity="0.7" transform="rotate(-12 49 34)" />
            <rect x="61" y="33" width="9" height="9" rx="2" fill="#FFFBF5" fillOpacity="0.7" transform="rotate(14 61 33)" />
            <path d="M64 15L58 46" stroke="#A3B18A" strokeWidth="3.5" strokeLinecap="round" />
          </g>
        );
      case 'v60':
        return (
          <g>
            <ellipse cx="60" cy="76" rx="26" ry="5" fill="#D5BEA4" />
            <path d="M43 48H77L82 74H38L43 48Z" fill="#FFFBF5" fillOpacity="0.7" stroke="#6F4E37" strokeWidth="2.2" />
            <path d="M40.5 60H79.5L81.5 73H38.5L40.5 60Z" fill="#6F4E37" fillOpacity="0.88" />
            <path d="M42 23H78L65 46H55L42 23Z" fill="#FFFBF5" stroke="#6F4E37" strokeWidth="2.2" />
            <path d="M48 25L60 44L72 25" fill="#E8D7C3" />
          </g>
        );
      case 'cappuccino':
      case 'latte':
      case 'mocha':
        return (
          <g>
            <ellipse cx="58" cy="69" rx="30" ry="6" fill="#D5BEA4" />
            <path d="M34 36H80L75 63C74 66.5 70 68 65 68H49C44 68 40 66.5 39 63L34 36Z" fill="#FFFBF5" stroke="#6F4E37" strokeWidth="2.4" />
            <path d="M79 41H85C89 41 91.5 44 91.5 48C91.5 52 89 55 85 55H76.5" stroke="#6F4E37" strokeWidth="2.4" fill="none" />
            <ellipse cx="57" cy="36" rx="23" ry="5" fill={illustrationKey === 'mocha' ? '#5C3A21' : '#C89B6E'} />
            <path d="M57 33C54 33 52 36 57 39C62 36 60 33 57 33Z" fill="#FFFBF5" />
          </g>
        );
      case 'matcha':
      case 'thai_tea':
      case 'chocolate':
      case 'red_velvet':
      case 'lemon_tea':
      case 'strawberry_milk': {
        const liquidColor: Record<string, string> = {
          matcha: '#7FA05B',
          thai_tea: '#D97B38',
          chocolate: '#5A3825',
          red_velvet: '#B84A52',
          lemon_tea: '#D48C3B',
          strawberry_milk: '#E88B9C',
        };
        const fillCol = liquidColor[illustrationKey] || '#7FA05B';
        return (
          <g>
            <ellipse cx="60" cy="76" rx="24" ry="5" fill="#D0D8C3" />
            <path d="M43 24H77L73 74H47L43 24Z" fill="#FFFBF5" stroke="#5A4636" strokeWidth="2.2" />
            <path d="M44.5 38H75.5L72.5 72.5H47.5L44.5 38Z" fill={fillCol} />
            <path d="M46 56H74L72.5 72.5H47.5L46 56Z" fill="#FFFBF5" fillOpacity="0.45" />
            {illustrationKey === 'lemon_tea' && (
              <circle cx="67" cy="37" r="7" fill="#F4C95D" stroke="#E0A82E" strokeWidth="1.5" />
            )}
            <path d="M65 14L59 42" stroke="#6F4E37" strokeWidth="3.2" strokeLinecap="round" />
          </g>
        );
      }
      case 'croissant':
        return (
          <g>
            <ellipse cx="60" cy="68" rx="36" ry="9" fill="#FFFBF5" stroke="#D7C0A5" strokeWidth="2" />
            <path d="M28 54C33 40 46 33 60 33C74 33 87 40 92 54C86 58 79 59 73 56C66 59 54 59 47 56C41 59 34 58 28 54Z" fill="#D49449" stroke="#8C5828" strokeWidth="2" />
            <path d="M47 36L45 55M60 33V57M73 36L75 55" stroke="#8C5828" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        );
      case 'donut':
        return (
          <g>
            <ellipse cx="60" cy="69" rx="33" ry="8" fill="#FFFBF5" stroke="#D7C0A5" strokeWidth="2" />
            <circle cx="60" cy="48" r="22" fill="#E3B178" stroke="#8C5828" strokeWidth="2" />
            <path d="M40 46C42 35 50 28 60 28C70 28 78 35 80 46C76 50 71 46 67 49C62 52 57 47 52 50C47 52 43 49 40 46Z" fill="#FFFBF5" />
            <circle cx="60" cy="48" r="7" fill="#F4E5CE" stroke="#8C5828" strokeWidth="1.8" />
          </g>
        );
      case 'fries':
        return (
          <g>
            <rect x="44" y="24" width="6" height="28" rx="2" fill="#F2BE42" stroke="#B87E1E" strokeWidth="1.5" transform="rotate(-8 44 24)" />
            <rect x="53" y="20" width="6" height="32" rx="2" fill="#F8CD5C" stroke="#B87E1E" strokeWidth="1.5" />
            <rect x="62" y="22" width="6" height="30" rx="2" fill="#F2BE42" stroke="#B87E1E" strokeWidth="1.5" transform="rotate(6 62 22)" />
            <rect x="70" y="26" width="6" height="26" rx="2" fill="#F8CD5C" stroke="#B87E1E" strokeWidth="1.5" transform="rotate(11 70 26)" />
            <path d="M39 42H81L75 74H45L39 42Z" fill="#6F4E37" stroke="#3E2723" strokeWidth="2" />
            <text x="60" y="62" textAnchor="middle" fill="#F5E6D3" fontSize="11" fontWeight="800" fontFamily="Poppins, sans-serif">89</text>
          </g>
        );
      case 'sandwich':
        return (
          <g>
            <ellipse cx="60" cy="70" rx="36" ry="8" fill="#FFFBF5" stroke="#D7C0A5" strokeWidth="2" />
            <path d="M30 56L60 32L90 56H30Z" fill="#E3B178" stroke="#8C5828" strokeWidth="2" strokeLinejoin="round" />
            <path d="M30 56H90V64H30V56Z" fill="#FFFBF5" stroke="#8C5828" strokeWidth="2" />
            <path d="M30 56H90" stroke="#A3B18A" strokeWidth="4" />
            <path d="M33 60H87" stroke="#D97B66" strokeWidth="3" />
          </g>
        );
      default:
        // Cheesecake, Brownies, Tiramisu, Cookies
        return (
          <g>
            <ellipse cx="60" cy="70" rx="34" ry="8" fill="#FFFBF5" stroke="#D7C0A5" strokeWidth="2" />
            <path d="M34 50L78 36L86 60L34 62V50Z" fill={p.secondary} stroke="#5C3A21" strokeWidth="2" strokeLinejoin="round" />
            <path d="M34 50L78 36L84 42L34 55V50Z" fill={p.accent} />
            <circle cx="58" cy="40" r="4" fill="#FFFBF5" />
          </g>
        );
    }
  };

  return (
    <div
      className="w-full h-full flex items-center justify-center relative overflow-hidden"
      style={{ backgroundColor: p.bg }}
    >
      <div
        className="absolute inset-0 opacity-30"
        style={{
          backgroundImage:
            'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.8) 0%, transparent 60%)',
        }}
      />
      <svg
        viewBox="0 0 120 90"
        className="w-3/4 h-3/4 drop-shadow-sm"
        aria-hidden="true"
      >
        {renderArtwork()}
      </svg>
    </div>
  );
};
