# Optional full-window map mode

Click “แผนที่เต็มจอ” beside Street/Satellite to expand the existing Leaflet map to the browser viewport. This is a page-layout mode, not an OS/browser Fullscreen API request. It works for both public and authorized staff views using the same existing controls and permissions.

- The top header and record context controls become an overlay drawer, revealed by the top edge. The sidebar becomes a left overlay drawer, revealed by the left edge.
- After the pointer leaves, a 450 ms delay permits crossing from the edge into the drawer. An active input/select or keyboard focus holds the drawer open. Hidden drawers are inert and cannot trap keyboard navigation.
- Persistent explicit top/side menu buttons provide touch and keyboard access. Menus never resize the map while opening. An always-visible exit button and Escape restore the normal layout; navigation to another page section also restores it.
- Escape does not steal the close action from an active select or visible modal. Existing dialog close buttons remain usable above the map/drawers.
- Map center and zoom are preserved using invalidateSize and the previous view. Existing filters, tile mode, layers, markers, patient data and role flags are neither reset nor duplicated.
- The initial layout remains normal, and the mode is not stored as an account or browser preference. Mobile widths and reduced-motion settings are supported.

Six new automated lifecycle tests cover default/off state, mouse crossing/leave, focus retention, touch buttons, Escape/dialog/select handling, section navigation and rapid enter/exit callbacks. The full existing suite passes (90 tests). Browser visual checks and deployment verification are reported separately; local server fixtures contain no patient records or credentials.
