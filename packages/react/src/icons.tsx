import type { ReactElement, SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

function Icon({ children, ...props }: IconProps): ReactElement {
  return (
    <svg
      className="gf-icon"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

export const ArrowUpIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M8 13V3M4 7l4-4 4 4" />
  </Icon>
);

export const ArrowDownIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M8 3v10M4 9l4 4 4-4" />
  </Icon>
);

export const ChevronRightIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M6 3.5 10.5 8 6 12.5" />
  </Icon>
);

export const ChevronLeftIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M10 3.5 5.5 8 10 12.5" />
  </Icon>
);

export const FirstIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M11.5 3.5 7 8l4.5 4.5M4.5 3.5v9" />
  </Icon>
);

export const LastIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4.5 3.5 9 8l-4.5 4.5M11.5 3.5v9" />
  </Icon>
);

export const FilterIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M2.5 3.5h11L9.5 8.5v4l-3-1.5v-2.5z" />
  </Icon>
);

export const MenuIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="8" cy="3.5" r=".6" fill="currentColor" />
    <circle cx="8" cy="8" r=".6" fill="currentColor" />
    <circle cx="8" cy="12.5" r=".6" fill="currentColor" />
  </Icon>
);

export const CloseIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="m4 4 8 8M12 4l-8 8" />
  </Icon>
);

export const PinIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M9.5 2.5 13.5 6.5 11 7.5 8.5 10 8 13 3 8l3-.5L8.5 5z M5.5 10.5 2.5 13.5" />
  </Icon>
);

export const ColumnsIcon = (p: IconProps) => (
  <Icon {...p}>
    <rect x="2.5" y="3" width="11" height="10" rx="1" />
    <path d="M6.5 3v10M10 3v10" />
  </Icon>
);

export const EyeOffIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M2 2l12 12M6.5 6.6a2 2 0 0 0 2.9 2.8M4.2 4.4C2.8 5.3 1.9 6.7 1.5 8c.9 2.6 3.4 4.5 6.5 4.5 1 0 2-.2 2.8-.6M7 3.6c.3-.1.7-.1 1-.1 3.100 0 5.600 1.900 6.500 4.500-.3.8-.7 1.500-1.300 2.200" />
  </Icon>
);

export const GroupIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M2.5 4h7M5 8h8.500M5 12h8.500M2.500 4v8h2.500" />
  </Icon>
);

export const ResizeIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M2 8h12M5 5 2 8l3 3M11 5l3 3-3 3" />
  </Icon>
);

export const ResetIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M3 8a5 5 0 1 0 1.500-3.500M3 2.500V5h2.500" />
  </Icon>
);

export const SearchIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="7" cy="7" r="4" />
    <path d="m10 10 3.500 3.500" />
  </Icon>
);

export const CutIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="4.5" cy="12" r="1.75" />
    <circle cx="11.5" cy="12" r="1.75" />
    <path d="M5.5 10.500 11 2.500M10.500 10.500 5 2.500" />
  </Icon>
);

export const CopyIcon = (p: IconProps) => (
  <Icon {...p}>
    <rect x="5.500" y="5.500" width="8" height="8" rx="1" />
    <path d="M3.500 10.500h-1v-8h8v1" />
  </Icon>
);

export const PasteIcon = (p: IconProps) => (
  <Icon {...p}>
    <rect x="3" y="3.500" width="10" height="10" rx="1" />
    <path d="M6 2.500h4v2H6z" />
  </Icon>
);

export const DownloadIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M8 2.500v7M5 7l3 3 3-3M3 13.500h10" />
  </Icon>
);
