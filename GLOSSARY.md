# Glossary

Canonical domain vocabulary for **Scrapbook**.

- **Library**: The single central archive of all saved **Library Items**, browsable as a searchable, tag-filtered masonry wall (accessible via a slide-out drawer that can expand to full-screen).
- **Library Item**: A reusable piece of media or reference saved once in the Library. Types: `image` (including GIFs), `video` (short clips), `bookmark` (webpage with cached title, thumbnail, and clickable source URL), or a promoted `note`. Shared fields: title, tags, source URL, local asset path.
- **Board**: A freeform digital junk-journal spread with its own **Page Background**, camera viewport, **Placements**, and **Board Elements**.
- **Page Background**: A Board's full-canvas backdrop: either a solid color (defaulting to warm light paper) or a background image (from the Library or uploaded locally, with cover/tile fit and dim overlay), plus an optional paper pattern (`dot`, `lined`, `graph`, or `none`).
- **Default Ink Adaptation**: Automatic contrast flipping when a Board's Page Background crosses between light and dark polarity: elements using the default dark ink flip to default light ink (and vice versa), along with the active drawing ink color.
- **Placement**: A Board-specific instance of a **Library Item**. Holds position, size, rotation, z-index, non-destructive crop state, optional **Photo Frame** (`none`, `polaroid`, `taped`, `torn`), board-local caption (rendered in the bottom white chin for `polaroid` frames), and caption font/size in `pt`. Removing a Placement leaves the underlying Library Item intact.
- **Board Element**: A board-local object that does not clutter the central Library:
  - **Note**: Freeform journal text or colored paper card on a Board (custom font, size in `pt`, text color, card background color or `transparent`, rotation). Can optionally be promoted to the Library.
  - **Section**: A resizable labeled cluster region on a Board with customizable border style (`sketch`, `dashed`, `dotted`, `solid`, `double`, `corners`, `none`), heading look (`tape`, `pill`, `tab`, `underline`, `plain`), heading font, heading size in `pt`, and color.
  - **Arrow**: A selectable, movable, endpoint-draggable hand-drawn connector (`curved`, `swoosh`, `straight`, `double`, `dashed`, `loop`), with flippable curve direction, ink color, and brush (`pen`, `marker`).
  - **Decor**: A drag-and-droppable hand-drawn doodle or decorative line/divider (movable, resizable, rotatable, recolorable). *(Explicitly excludes physical ephemera like stamps, washi tape stickers, or paperclips as standalone decor.)*
  - **Stroke**: A freehand sketch path drawn with `pen`, `marker`, or `highlighter` ink.
- **Bookmarklet**: A one-click browser bookmark snippet that posts the current webpage URL or image straight to Scrapbook's local server, creating a Library Item without switching tabs.
