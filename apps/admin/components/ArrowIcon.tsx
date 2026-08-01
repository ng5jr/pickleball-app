export interface ArrowIconProps {
  direction?: "forward" | "back";
  size?: number;
  className?: string;
}

export default function ArrowIcon({
  direction = "forward",
  size = 18,
  className,
}: ArrowIconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <g transform={direction === "back" ? "rotate(180 12 12)" : undefined}>
        <path
          d="M4 12h16M14 6l6 6-6 6"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="square"
          strokeLinejoin="miter"
        />
      </g>
    </svg>
  );
}
