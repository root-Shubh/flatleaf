const PATHS = {
  camera:
    "M4 8.5A2.5 2.5 0 0 1 6.5 6H8l1.3-1.8h5.4L16 6h1.5A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5zM12 9a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z",
  image:
    "M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM4 17l5-5 4 4 3-3 4 4M15.5 7.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z",
  share: "M12 15V4m0 0L8 8m4-4 4 4M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5",
  trash: "M5 7h14M10 7V5h4v2m-7 0 1 12a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1l1-12M10 11v5m4-5v5",
  back: "M15 5l-7 7 7 7",
  left: "M14 7l-5 5 5 5",
  right: "M10 7l5 5-5 5",
  check: "M5 12.5l4.5 4.5L19 7.5",
  plus: "M12 5v14M5 12h14",
  pdf: "M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm7 0v5h5M9 13h6M9 17h4",
  rotate: "M19 12a7 7 0 1 1-2.2-5.1M18 3v4.5h-4.5",
  expand: "M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5",
  edit: "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4",
  text: "M5 7V5h14v2M12 5v14M9 19h6",
  pen: "M3 17c3-6 5-9 7-9s0 8 2 8 3-5 5-5 1 4 4 3M3 21h18",
  calendar: "M5 6h14v14H5zM5 10h14M8 4v4m8-4v4",
  marker: "M9 14l-3 3v2h4l2-2m-3-3 8-9 4 4-9 8m-3-3 3 3M4 22h16",
  eraser: "M8 19l-4-4 10-10 6 6-8 8zm0 0h12M9 10l6 6",
  undo: "M9 7 5 11l4 4M5 11h9a5 5 0 0 1 0 10h-2",
} as const;

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
