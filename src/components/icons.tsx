import type { SVGProps } from "react";

export type IconProps = SVGProps<SVGSVGElement> & {
  filled?: boolean;
};

function BaseIcon({
  children,
  className = "h-4 w-4",
  filled = false,
  ...props
}: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={filled ? 2.15 : 1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function HomeIcon({ filled = false, ...props }: IconProps) {
  if (filled) {
    return (
      <BaseIcon filled {...props}>
        <path
          d="M12.66 2.26a1 1 0 0 0-1.32 0L2.34 10.2a1 1 0 0 0 .66 1.75H4.5V20a1.5 1.5 0 0 0 1.5 1.5h3.75v-5.75a.75.75 0 0 1 .75-.75h3a.75.75 0 0 1 .75.75v5.75H18a1.5 1.5 0 0 0 1.5-1.5v-8.05H21a1 1 0 0 0 .66-1.75l-9-7.94Z"
          fill="currentColor"
          stroke="none"
        />
      </BaseIcon>
    );
  }
  return (
    <BaseIcon {...props}>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
      <path d="M9.5 21v-6h5v6" />
    </BaseIcon>
  );
}

export function UsersIcon({ filled = false, ...props }: IconProps) {
  if (filled) {
    return (
      <BaseIcon filled {...props}>
        <circle cx="9" cy="7.5" r="3.8" fill="currentColor" stroke="none" />
        <path
          d="M2.5 20.5v-.9A5.6 5.6 0 0 1 8.1 14h1.8a5.6 5.6 0 0 1 5.6 5.6v.9a.75.75 0 0 1-.75.75H3.25a.75.75 0 0 1-.75-.75Z"
          fill="currentColor"
          stroke="none"
        />
        <circle cx="16.8" cy="8.2" r="2.8" fill="currentColor" stroke="none" opacity={0.85} />
        <path
          d="M17.2 14.3a4.6 4.6 0 0 1 4.3 4.6v1.6a.75.75 0 0 1-.75.75h-3.4a7 7 0 0 0-.45-2.6 6.8 6.8 0 0 0-1.95-2.9c.65-.92 1.4-1.45 2.25-1.45Z"
          fill="currentColor"
          stroke="none"
          opacity={0.85}
        />
      </BaseIcon>
    );
  }
  return (
    <BaseIcon {...props}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </BaseIcon>
  );
}

export function GridNineIcon({ filled = false, ...props }: IconProps) {
  return (
    <BaseIcon filled={filled} {...props}>
      <rect x="3" y="3" width="5" height="5" rx="1" fill={filled ? "currentColor" : "none"} />
      <rect x="9.5" y="3" width="5" height="5" rx="1" fill={filled ? "currentColor" : "none"} />
      <rect x="16" y="3" width="5" height="5" rx="1" fill={filled ? "currentColor" : "none"} />
      <rect x="3" y="9.5" width="5" height="5" rx="1" fill={filled ? "currentColor" : "none"} />
      <rect x="9.5" y="9.5" width="5" height="5" rx="1" fill={filled ? "currentColor" : "none"} />
      <rect x="16" y="9.5" width="5" height="5" rx="1" fill={filled ? "currentColor" : "none"} />
      <rect x="3" y="16" width="5" height="5" rx="1" fill={filled ? "currentColor" : "none"} />
      <rect x="9.5" y="16" width="5" height="5" rx="1" fill={filled ? "currentColor" : "none"} />
      <rect x="16" y="16" width="5" height="5" rx="1" fill={filled ? "currentColor" : "none"} />
    </BaseIcon>
  );
}

export function ClipboardCheckIcon({ filled = false, ...props }: IconProps) {
  if (filled) {
    return (
      <BaseIcon filled {...props}>
        <rect x="7.5" y="2" width="9" height="4.2" rx="1.2" fill="currentColor" stroke="none" />
        <path
          d="M6.2 4.5a2 2 0 0 0-2 2V20a2 2 0 0 0 2 2h11.6a2 2 0 0 0 2-2V6.5a2 2 0 0 0-2-2h-.6v.4a2.2 2.2 0 0 1-2.2 2.2H9a2.2 2.2 0 0 1-2.2-2.2v-.4h-.6Z"
          fill="currentColor"
          stroke="none"
        />
        <path d="m9 14.3 2 2 4.2-4.2" stroke="white" strokeWidth={2.2} fill="none" />
      </BaseIcon>
    );
  }
  return (
    <BaseIcon {...props}>
      <rect x="8" y="2" width="8" height="4" rx="1" />
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
      <path d="m9 14 2 2 4-4" />
    </BaseIcon>
  );
}

export function TrendingUpIcon({ filled = false, ...props }: IconProps) {
  if (filled) {
    return (
      <BaseIcon filled {...props}>
        <path d="M3 17.5 8.5 11l4.8 4.2L20.5 7" stroke="currentColor" strokeWidth={2.4} fill="none" />
        <path d="M16 7h5v5z" fill="currentColor" stroke="currentColor" strokeWidth={1.2} />
        <circle cx="8.5" cy="11" r="1.4" fill="currentColor" stroke="none" />
        <circle cx="13.3" cy="15.2" r="1.4" fill="currentColor" stroke="none" />
      </BaseIcon>
    );
  }
  return (
    <BaseIcon {...props}>
      <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
      <polyline points="16 7 22 7 22 13" />
    </BaseIcon>
  );
}

export function GitBranchIcon({ filled = false, ...props }: IconProps) {
  return (
    <BaseIcon filled={filled} {...props}>
      <line x1="6" y1="3" x2="6" y2="15" strokeWidth={filled ? 2.4 : 1.85} />
      <circle cx="18" cy="6" r="3" fill={filled ? "currentColor" : "none"} />
      <circle cx="6" cy="18" r="3" fill={filled ? "currentColor" : "none"} />
      <path d="M18 9a9 9 0 0 1-9 9" strokeWidth={filled ? 2.4 : 1.85} />
    </BaseIcon>
  );
}

export function ActivityIcon({ filled = false, ...props }: IconProps) {
  if (filled) {
    return (
      <BaseIcon filled {...props}>
        <polyline
          points="2 12.5 6 12.5 9 4 14.5 20.5 18 12.5 22 12.5"
          strokeWidth={2.5}
        />
        <circle cx="9" cy="4" r="1.5" fill="currentColor" stroke="none" />
        <circle cx="14.5" cy="20.5" r="1.5" fill="currentColor" stroke="none" />
      </BaseIcon>
    );
  }
  return (
    <BaseIcon {...props}>
      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
    </BaseIcon>
  );
}

export function InboxIcon({ filled = false, ...props }: IconProps) {
  if (filled) {
    return (
      <BaseIcon filled {...props}>
        <path
          d="M7.24 4a2 2 0 0 0-1.79 1.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24Z"
          fill="currentColor"
          stroke="none"
        />
        <path
          d="M2.5 12h5.2l1.8 2.8h5l1.8-2.8h5.2"
          stroke="white"
          strokeWidth={2}
          fill="none"
        />
      </BaseIcon>
    );
  }
  return (
    <BaseIcon {...props}>
      <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
      <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
    </BaseIcon>
  );
}

export function BriefcaseIcon({ filled = false, ...props }: IconProps) {
  if (filled) {
    return (
      <BaseIcon filled {...props}>
        <path
          d="M9.5 3.5A1.5 1.5 0 0 0 8 5v2H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-4V5a1.5 1.5 0 0 0-1.5-1.5h-5ZM10 5.5h4V7h-4V5.5Z"
          fill="currentColor"
          stroke="none"
        />
        <path d="M2.5 13h19" stroke="white" strokeWidth={1.8} />
      </BaseIcon>
    );
  }
  return (
    <BaseIcon {...props}>
      <rect x="2" y="7" width="20" height="14" rx="2" />
      <path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
      <path d="M2 13h20" />
    </BaseIcon>
  );
}

export function BarChartIcon({ filled = false, ...props }: IconProps) {
  if (filled) {
    return (
      <BaseIcon filled {...props}>
        <rect x="4" y="13" width="3.8" height="7.5" rx="1" fill="currentColor" stroke="none" />
        <rect x="10.1" y="4" width="3.8" height="16.5" rx="1" fill="currentColor" stroke="none" />
        <rect x="16.2" y="9" width="3.8" height="11.5" rx="1" fill="currentColor" stroke="none" />
      </BaseIcon>
    );
  }
  return (
    <BaseIcon {...props}>
      <line x1="18" y1="20" x2="18" y2="10" />
      <line x1="12" y1="20" x2="12" y2="4" />
      <line x1="6" y1="20" x2="6" y2="14" />
      <line x1="2" y1="20" x2="22" y2="20" />
    </BaseIcon>
  );
}

export function RouteIcon({ filled = false, ...props }: IconProps) {
  return (
    <BaseIcon filled={filled} {...props}>
      <circle cx="6" cy="19" r="3" fill={filled ? "currentColor" : "none"} />
      <path
        d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"
        strokeWidth={filled ? 2.4 : 1.85}
      />
      <circle cx="18" cy="5" r="3" fill={filled ? "currentColor" : "none"} />
    </BaseIcon>
  );
}

export function DatabaseIcon({ filled = false, ...props }: IconProps) {
  if (filled) {
    return (
      <BaseIcon filled {...props}>
        <ellipse cx="12" cy="5" rx="8.5" ry="3" fill="currentColor" stroke="none" />
        <path
          d="M3.5 7.4V11c0 1.66 3.8 3 8.5 3s8.5-1.34 8.5-3V7.4c-1.85 1.32-4.96 2.1-8.5 2.1s-6.65-.78-8.5-2.1Z"
          fill="currentColor"
          stroke="none"
        />
        <path
          d="M3.5 13.4V18.5c0 1.66 3.8 3 8.5 3s8.5-1.34 8.5-3v-5.1c-1.85 1.32-4.96 2.1-8.5 2.1s-6.65-.78-8.5-2.1Z"
          fill="currentColor"
          stroke="none"
        />
      </BaseIcon>
    );
  }
  return (
    <BaseIcon {...props}>
      <ellipse cx="12" cy="5" rx="9" ry="3" />
      <path d="M3 5v14a9 3 0 0 0 18 0V5" />
      <path d="M3 12a9 3 0 0 0 18 0" />
    </BaseIcon>
  );
}

export function ShieldIcon({ filled = false, ...props }: IconProps) {
  if (filled) {
    return (
      <BaseIcon filled {...props}>
        <path
          d="M12 2 4 5v7c0 6 8 10 8 10s8-4 8-10V5l-8-3Z"
          fill="currentColor"
          stroke="none"
        />
        <path d="m8.8 12.1 2.2 2.2 4.3-4.3" stroke="white" strokeWidth={2.2} fill="none" />
      </BaseIcon>
    );
  }
  return (
    <BaseIcon {...props}>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <path d="m9 12 2 2 4-4" />
    </BaseIcon>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </BaseIcon>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </BaseIcon>
  );
}

export function MenuIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <line x1="4" y1="6" x2="20" y2="6" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="18" x2="20" y2="18" />
    </BaseIcon>
  );
}

export function XIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </BaseIcon>
  );
}

export function AlertTriangleIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="m10.29 3.86-8.48 14.7A2 2 0 0 0 3.53 21h16.94a2 2 0 0 0 1.72-2.44l-8.48-14.7a2 2 0 0 0-3.42 0Z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </BaseIcon>
  );
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </BaseIcon>
  );
}
