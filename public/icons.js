// Lucide icons, see assets/lucide-LICENSE.txt
const icons = {
  // The three mode symbols share the wordmark’s stepped edges.
  "calendar-days":
    '<path fill-rule="evenodd" stroke="none" fill="currentColor" d="M2 4H6V1H9V4H15V1H18V4H22V22H2ZM4 9V20H20V9ZM6 11H9V14H6ZM11 11H14V14H11ZM16 11H18V14H16ZM6 16H9V18H6ZM11 16H14V18H11Z"/>',
  target:
    '<path stroke="none" fill="currentColor" fill-rule="evenodd" d="M8 1H16V3H19V5H21V8H23V16H21V19H19V21H16V23H8V21H5V19H3V16H1V8H3V5H5V3H8ZM8 4V6H6V8H4V16H6V18H8V20H16V18H18V16H20V8H18V6H16V4ZM9 7H15V9H17V15H15V17H9V15H7V9H9ZM10 10V14H14V10Z"/>',
  "users-round":
    '<path stroke="none" fill="currentColor" d="M4 3H9V5H11V10H9V12H4V10H2V5H4ZM15 3H20V5H22V10H20V12H15V10H13V5H15ZM3 14H10V16H11V21H1V16H3ZM14 14H21V16H23V21H13V16H14Z"/>',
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
  "circle-question-mark":
    '<circle cx="12" cy="12" r="10" />\n  <path d="M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5" />\n  <path d="M12 17h.01" />',
  house:
    '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />\n  <path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />',
  share: '<path d="M12 15V2m-5 5 5-5 5 5M7 10H4v11h16V10h-3"/>',
  download: '<path d="M12 2v13m-5-5 5 5 5-5M3 15v6h18v-6"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2" />\n  <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />',
  "rotate-ccw":
    '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />\n  <path d="M3 3v5h5" />',
  check: '<path d="M20 6 9 17l-5-5" />',
  zap: '<path d="M15.914 4a1.5 1.5 0 0 0-2.474-1.561l-9 9A1.5 1.5 0 0 0 5.5 14h4.002a.5.5 0 0 1 .471.666L8.086 20a1.5 1.5 0 0 0 2.475 1.56l9-9A1.5 1.5 0 0 0 18.5 10h-3.997a.5.5 0 0 1-.472-.667z" />',
};
