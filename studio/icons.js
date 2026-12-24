// Lucide icons, see assets/lucide-LICENSE.txt
const icons = {
  "calendar-days":
    '<path d="M8 2v3" />\n  <path d="M16 2v3" />\n  <rect x="3" y="3" width="18" height="18" rx="2" />\n  <path d="M3 9h18" />\n  <path d="M8 13h.01" />\n  <path d="M12 13h.01" />\n  <path d="M16 13h.01" />\n  <path d="M8 17h.01" />\n  <path d="M12 17h.01" />\n  <path d="M16 17h.01" />',
  crosshair:
    '<circle cx="12" cy="12" r="10" />\n  <line x1="22" x2="18" y1="12" y2="12" />\n  <line x1="6" x2="2" y1="12" y2="12" />\n  <line x1="12" x2="12" y1="6" y2="2" />\n  <line x1="12" x2="12" y1="22" y2="18" />',
  "users-round":
    '<path d="M18 21a8 8 0 0 0-16 0" />\n  <circle cx="10" cy="8" r="5" />\n  <path d="M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3" />',
  flame:
    '<path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4" />',
  "volume-2":
    '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z" />\n  <path d="M16 9a5 5 0 0 1 0 6" />\n  <path d="M19.364 18.364a9 9 0 0 0 0-12.728" />',
  "volume-x":
    '<path d="M11 4.702a.7.7 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.7.7 0 0 0 11 19.298z" />\n  <path d="m16.5 14.5 5-5" />\n  <path d="m16.5 9.5 5 5" />',
  "user-round":
    '<circle cx="12" cy="8" r="5" />\n  <path d="M20 21a8 8 0 0 0-16 0" />',
  "arrow-right": '<path d="M5 12h14" />\n  <path d="m12 5 7 7-7 7" />',
  "chevron-right": '<path d="m9 18 6-6-6-6" />',
  "chevron-left": '<path d="m15 18-6-6 6-6" />',
  radio:
    '<path d="M16.247 7.761a6 6 0 0 1 0 8.478" />\n  <path d="M19.075 4.933a10 10 0 0 1 0 14.134" />\n  <path d="M4.925 19.067a10 10 0 0 1 0-14.134" />\n  <path d="M7.753 16.239a6 6 0 0 1 0-8.478" />\n  <circle cx="12" cy="12" r="2" />',
  "circle-question-mark":
    '<circle cx="12" cy="12" r="10" />\n  <path d="M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5" />\n  <path d="M12 17h.01" />',
  house:
    '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />\n  <path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2" />\n  <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />',
  "rotate-ccw":
    '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />\n  <path d="M3 3v5h5" />',
  check: '<path d="M20 6 9 17l-5-5" />',
  "clock-3": '<circle cx="12" cy="12" r="10" />\n  <path d="M12 6v6h4" />',
  x: '<path d="M18 6 6 18" />\n  <path d="m6 6 12 12" />',
  "chart-no-axes-column":
    '<path d="M5 21v-6" />\n  <path d="M12 21V3" />\n  <path d="M19 21V9" />',
  trophy:
    '<path d="M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2" />\n  <path d="M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2" />\n  <path d="M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3" />\n  <path d="M4 22h16" />\n  <path d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z" />\n  <path d="M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3" />',
  zap: '<path d="M15.914 4a1.5 1.5 0 0 0-2.474-1.561l-9 9A1.5 1.5 0 0 0 5.5 14h4.002a.5.5 0 0 1 .471.666L8.086 20a1.5 1.5 0 0 0 2.475 1.56l9-9A1.5 1.5 0 0 0 18.5 10h-3.997a.5.5 0 0 1-.472-.667z" />',
  "calendar-check-2":
    '<path d="M19 3H5" />\n  <path d="M21 13V5" />\n  <path d="M21 5a2 2 0 0 0-2-2" />\n  <path d="M3 19a2 2 0 0 0 2 2" />\n  <path d="M3 5v14" />\n  <path d="M5 3a2 2 0 0 0-2 2" />\n  <path d="m16 19 2 2 4-4" />\n  <path d="M16 2v3" />\n  <path d="M3 9h18" />\n  <path d="M5 21h7.5" />\n  <path d="M8 2v3" />',
  target:
    '<circle cx="12" cy="12" r="10" />\n  <circle cx="12" cy="12" r="6" />\n  <circle cx="12" cy="12" r="2" />',
  play: '<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z" />',
};
