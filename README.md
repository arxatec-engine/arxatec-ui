# arxatec-ui

React component kit for **Arxatec** products: primitives built on **Radix UI**, styling with **Tailwind CSS v4**, animations, and ready-made pieces for forms, data, maps, and more.

## Requirements

- **React** 18 or 19 (`react` and `react-dom` are _peer dependencies_).
- A bundler that supports **ESM** (recommended: **Vite**).
- **Tailwind CSS v4** and the **`@tailwindcss/vite`** plugin (or an equivalent pipeline that processes the library stylesheet).

## Installation

```bash
npm install arxatec-ui
```

Make sure React is installed in your app:

```bash
npm install react react-dom
```

## Global styles

The package exposes a single stylesheet (theme tokens, Tailwind, shadcn-style utilities):

```ts
// e.g. in main.tsx or App.tsx
import "arxatec-ui/styles.css";
```

That CSS uses Tailwind v4 features (`@import "tailwindcss"`, `@theme`, etc.). Your build **must process** it with Tailwind (serving the raw file without compiling is not enough).

The same stylesheet **also appends** CSS extracted from the library build (TipTap / `RichTextEditor`, hashed classes from **CSS modules** such as `DescriptionMarkdownEditor`, etc.). You do **not** import those files separately; `arxatec-ui/styles.css` is the one entry for consumers.

### Vite + Tailwind v4

1. Install Tailwind, the official Vite plugin and the typography plugin used by
   the library stylesheet:

   ```bash
   npm install tailwindcss @tailwindcss/vite @tailwindcss/typography
   ```

2. In `vite.config.ts`:

   ```ts
   import tailwindcss from "@tailwindcss/vite";
   import { defineConfig } from "vite";

   export default defineConfig({
     plugins: [tailwindcss()],
   });
   ```

3. If production builds **drop classes** that only appear inside `node_modules/arxatec-ui`, point Tailwind at the library’s compiled JS, for example in your entry CSS (Tailwind v4):

   ```css
   @source "../../node_modules/arxatec-ui/dist/**/*.js";
   ```

   Adjust the path relative to your CSS file.

### Dark mode

The theme expects a **`.dark`** ancestor (e.g. `className="dark"` on `<html>`).

### Color ownership

`arxatec-ui` owns brand and generic interface tokens: primary/accent, surfaces,
text, borders, focus, selection, editor colors, file icons and generic charts.
Shared feedback uses the existing `status-*` tokens in both themes: error red,
success green, warning amber and information blue. `--theme-hue` remains
available for brand accents and loading/selection tints. Inspect
`Foundations/WorkspacePalette` in Storybook for generic messages and real toasts.

Lawyer Platform owns product color families, their workspace tint, case states
and urgency, task priorities, calendar swatches, licenses, finance/billing
badges and chart series. Source candidate `0.1.78` removes those product tokens
and their `--color-*` Tailwind mappings from this library. The platform defines
them in `src/styles/themes/product-colors.css` and imports them after this
stylesheet, in the same CSS entry, so Tailwind can generate product utilities.
Migrate those application styles before updating the library.

Task tags use the application's persisted HEX or HEX presets and contrasting
text; their obsolete `--task-tag-*` tokens are also removed. User-selected,
provider and export colors stay with the consuming product.

The registry version is `0.1.75` (verified 2026-10-30). The `0.1.78` candidate
is validated as a tarball in an isolated consumer before publication; production
consumers update from the registry after publication.

## Basic usage

```tsx
import { Button, Card, CardHeader, CardTitle, CardContent } from "arxatec-ui";

export function Example() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Hello</CardTitle>
      </CardHeader>
      <CardContent>
        <Button>Action</Button>
      </CardContent>
    </Card>
  );
}
```

Patterns follow **shadcn**-style APIs (compound components with named exports).

## Package exports

Import general components, hooks, prop types and utilities with named imports
from `arxatec-ui`. The grouped component entries are optional. The library
preserves modules and declares side effects so compatible bundlers can discard
unused exports in production builds.

### Components (overview)

- **Forms & text:** `Button`, `Input`, `Textarea`, `Label`, `Checkbox`, `RadioGroup`, `Select`, `Slider`, `Toggle`, `InputOTP`, `FileDropZone`, `LocationInput`, `DateRangePicker`, `Calendar`, `AsyncSelect`, `DescriptionMarkdownEditor`, `RichTextEditor`, and more.
- **Surfaces & navigation:** `Card`, `Dialog`, `Sheet`, `Drawer`, `Popover`, `Tooltip`, `DropdownMenu`, `ContextMenu`, `Tabs`, `Breadcrumb`, `Pagination`, `PaginationController`, `Sidebar`, `Command`, `Collapsible`, and more.
- **Data & feedback:** `Table`, `Badge`, `Skeleton`, `Progress`, `StatusMessage`, `AsyncBoundary`, `AsyncCommandList`, `Chart`, `Carousel`, and more.
- **Maps:** `MapView`, `MapPicker`.
- **Extras:** `Toaster` (Sonner), `Logo`, `IconPicker`, `EmojiPicker`, brand icons, animated icons, etc.

`SheetContent` in source candidate `0.1.81` floats 8 px from the viewport edges
with `rounded-md` corners and a border on all sides. This applies to
`side="right" | "left" | "top" | "bottom"`;
full-width content also keeps the outer spacing on small screens.

`Dialog` and `Sheet` draw their own close button. Source candidate `1.4.1` reads
its accessible name from `CloseLabelProvider`; without a provider it stays
"Close". Mount one provider at the application root, with the text in the active
language. It covers every overlay opened below it, portals included:

```tsx
import { CloseLabelProvider } from "arxatec-ui";

<CloseLabelProvider label={t("actions.close")}>
  <App />
</CloseLabelProvider>;
```

Both cover the whole window. In source candidate `1.4.1`, `OverlayContainerContext`
keeps them inside one area, such as a tab or a split pane, and the rest of the
application stays usable:

```tsx
import { OverlayContainerContext } from "arxatec-ui";

const [container, setContainer] = useState<HTMLElement | null>(null);

<section className="relative">
  {container && (
    <OverlayContainerContext.Provider value={container}>
      <Page />
    </OverlayContainerContext.Provider>
  )}
  <div
    ref={setContainer}
    data-overlay-focus={isPaneFocused}
    className="pointer-events-none absolute inset-0 overflow-clip [contain:layout_paint] *:pointer-events-auto"
  />
</section>;
```

These overlays are not modal. Only their backdrop, their buttons and Escape close
them. `data-overlay-focus` tells which container is in use: Escape goes to the last
overlay of the one marked `"true"`, and overlays that open or close in one marked
`"false"` do not move the focus. `[data-scoped-overlay]` selects the backdrop.

`ScrollArea` draws the element that scrolls. With `viewportAsChild` it uses its only
child instead, for content that listens to its own scroll or already brings a
viewport. `EmojiPickerContent` brings one, and `contentAsChild` lets both share it:

```tsx
<ScrollArea viewportAsChild>
  <EmojiPickerContent contentAsChild />
</ScrollArea>
```

`ImageCropDialog` accepts `labels` for its title, description and buttons, and
`AvatarInput` passes `labels.crop` to it. Both keep their Spanish texts without them.

`Input` names the button that shows a password. The texts are in Spanish by default, and
`showPasswordLabel` and `hidePasswordLabel` change them, in `Input` and in `FormInput`.

`Checkbox` and `RadioGroup` outline an unselected control with
`--muted-foreground`, which keeps at least 3:1 against `--background` and
`--card` in both themes (WCAG 1.4.11). `--input` stays reserved for text fields.

`Logo` in source candidate `0.1.74` accepts
`variant="arxatec" | "academy" | "management" | "design"`. The `design` variant
is pending publication; the npm registry reports `0.1.72`, reverified on
2026-10-17. Omitting `variant` renders the original Arxatec logo. All four inline
SVGs preserve their proportions and inherit their color through `currentColor`:

```tsx
import { Logo } from "arxatec-ui";

<Logo className="h-8 w-auto text-foreground" />;
<Logo variant="academy" className="h-8 w-auto text-foreground" />;
<Logo variant="management" className="h-8 w-auto text-foreground" />;
<Logo variant="design" className="h-8 w-auto text-foreground" />;
```

`AppleIsotype` is an inline SVG with a transparent background. It inherits its
color through `currentColor` and accepts SVG props, including `className` and
ARIA attributes:

```tsx
import { AppleIsotype } from "arxatec-ui";

<AppleIsotype className="size-4 text-foreground" aria-hidden="true" />;
```

The full list matches the `export *` entries in [`src/index.ts`](./src/index.ts).

### Editable fields (0.1.72)

Import property rows, inline editing, table cells, color selection and save
feedback from `arxatec-ui`. The optional `/editable-fields` entry groups the same
APIs. These components receive values and callbacks; the application owns
validation, persistence and retry logic.

| Component               | Source                                                                                                                                       |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `PropertyRow`           | [`src/components/property_row/index.tsx`](./src/components/property_row/index.tsx)                                                           |
| `InlineEditableText`    | [`src/components/inline_editable_text/index.tsx`](./src/components/inline_editable_text/index.tsx)                                           |
| `InlineOptionField`     | [`src/components/inline_option_field/index.tsx`](./src/components/inline_option_field/index.tsx)                                             |
| `InlineDateField`       | [`src/components/inline_date_field/index.tsx`](./src/components/inline_date_field/index.tsx)                                                 |
| `InlineMarkdownField`   | [`src/components/inline_markdown_field/index.tsx`](./src/components/inline_markdown_field/index.tsx)                                         |
| `InlineDurationField`   | [`src/components/inline_duration_field/index.tsx`](./src/components/inline_duration_field/index.tsx)                                         |
| `TableDateField`        | [`src/components/table_date_field/index.tsx`](./src/components/table_date_field/index.tsx)                                                   |
| `TableOptionField`      | [`src/components/table_option_field/index.tsx`](./src/components/table_option_field/index.tsx)                                               |
| `AutosaveStatus`        | [`src/components/autosave_status/index.tsx`](./src/components/autosave_status/index.tsx)                                                     |
| `AutosaveFieldStatus`   | [`src/components/autosave_field_status/index.tsx`](./src/components/autosave_field_status/index.tsx)                                         |
| `SelectTableHeader`     | [`src/components/select_table_header/index.tsx`](./src/components/select_table_header/index.tsx)                                             |
| `HexColorPickerContent` | [`src/components/hex_color_picker/hex_color_picker_content/index.tsx`](./src/components/hex_color_picker/hex_color_picker_content/index.tsx) |
| `HexColorPickerPopover` | [`src/components/hex_color_picker/hex_color_picker_popover/index.tsx`](./src/components/hex_color_picker/hex_color_picker_popover/index.tsx) |

Configure shared copy, date-fns locale, date formats and swatches with
`EditableFieldsProvider`. A partial configuration inherits the nearest provider;
the default copy and date locale are Spanish. Supply all shared labels when
switching the whole interface to another language. Field-specific labels such as
`ariaLabel`, `emptyText` and `clearLabel` remain component props.

```tsx
import { useState } from "react";
import { enUS } from "date-fns/locale";
import { FileText } from "lucide-react";
import {
  EditableFieldsProvider,
  InlineEditableText,
  PropertyRow,
} from "arxatec-ui";

export function DocumentName() {
  const [name, setName] = useState("Shared document");
  return (
    <EditableFieldsProvider
      locale={enUS}
      dateFormat="MMMM d, yyyy"
      tableDateFormat="MMM d, yyyy"
      labels={{
        empty: "Add…",
        hint: "Enter to save · Esc to cancel",
        hours: "Hours",
        minutes: "Minutes",
        saving: "Saving…",
        saved: "Saved",
        savedAgo: "Saved a moment ago",
        offline: "Offline · changes will save when connected",
        genericError: "Could not save. Check your connection.",
        retry: "Retry",
        acceptColor: "Accept",
        clearColor: "Clear color",
        selectColor: "Select color",
        changeColor: "Change color",
        currentColor: "current",
      }}
    >
      <PropertyRow icon={FileText} label="Name">
        <InlineEditableText
          value={name}
          onCommit={setName}
          ariaLabel="Document name"
        />
      </PropertyRow>
    </EditableFieldsProvider>
  );
}
```

`InlineEditableText` commits on Enter or blur, cancels with Escape and accepts a
`validate` callback. Multiline text commits with Ctrl/⌘ + Enter.
`InlineDurationField` receives seconds; `InlineDateField` receives `Date` values;
`TableDateField` receives and emits ISO strings or `null`. Table fields preserve
focus and stop click/key events inside their popovers from activating their row.

`InlineFieldTrigger` supplies the shared button style for application-specific
selectors and forwards its ref. `useEditableFields`, configuration and component
prop types, `AutosaveFieldState`, `AutosaveStatusValue`, `normalizeHexColor`,
`hexColorOrFallback`, `HEX_COLOR_SWATCHES` and `HEX_COLOR_PICKER_FALLBACK` are also
exported from `arxatec-ui` and the optional `/editable-fields` entry.

### Provider icons (0.1.72)

Import the multicolor integration SVGs from `arxatec-ui`. The optional
`/provider-icons` entry exposes the same components:

| Component                | Source                                                                                                                                       |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `GoogleCalendarIsotype`  | [`src/components/icons/components/google_calendar_isotype/index.tsx`](./src/components/icons/components/google_calendar_isotype/index.tsx)   |
| `GoogleDriveIsotype`     | [`src/components/icons/components/google_drive_isotype/index.tsx`](./src/components/icons/components/google_drive_isotype/index.tsx)         |
| `OneDriveIsotype`        | [`src/components/icons/components/onedrive_isotype/index.tsx`](./src/components/icons/components/onedrive_isotype/index.tsx)                 |
| `OutlookCalendarIsotype` | [`src/components/icons/components/outlook_calendar_isotype/index.tsx`](./src/components/icons/components/outlook_calendar_isotype/index.tsx) |

```tsx
import { GoogleDriveIsotype } from "arxatec-ui";

<GoogleDriveIsotype className="size-5" aria-hidden="true" />;
```

The icons accept standard SVG props and namespace their internal definitions per
instance. The existing `GoogleDriveIcon` and `OneDriveIcon` keep their outline
appearance.

### Animated navigation icons (1.3.0)

Import animated glyphs such as `TimerIcon`, `FolderClosedIcon`, `PuzzleIcon`,
`MessagesSquareIcon` and `SettingsIcon` from `arxatec-ui`. An icon animates on
hover by itself. Give it a ref from `useAnimatedIcon` to trigger motion from the
full button or link, including keyboard focus.

```tsx
import { TimerIcon, useAnimatedIcon } from "arxatec-ui";

function TimeTrackingButton() {
  const { iconRef, ...animationHandlers } = useAnimatedIcon();

  return (
    <button type="button" {...animationHandlers}>
      <TimerIcon ref={iconRef} size={16} aria-hidden="true" />
      Time tracking
    </button>
  );
}
```

Use `AnimatedIcon` with an existing glyph as its child to animate a
user-selected icon. Both APIs honor `prefers-reduced-motion`. The gallery is
available in Storybook under **Components › AnimatedIcons**. Attribution is
included with the package. [Lucide Animated license](./licenses/lucide-animated.txt)
and [Lucide license](./licenses/lucide.txt).

Version 1.4.0 adds Lucide Animated components for file operations, document
scanning, audio, and workspace navigation. Examples include `GitMergeIcon`,
`GitForkIcon`, `FilePenLineIcon`, `ScanTextIcon`, `AudioLinesIcon`,
`MessageSquareMoreIcon`, `FolderOpenIcon`, and `BlocksIcon`. `BookTextIcon` uses
the Lucide Animated motion. Pass `size` to use the same icon in a card or a tab.

### Animated text, connectivity and icon/emoji selection (0.1.72)

Use named imports from `arxatec-ui` for these components. Individual entries are
also available as optional APIs:

| Optional entry                 | Components                                    | Source                                                                                     |
| ------------------------------ | --------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `arxatec-ui/shiny-text`        | `ShinyText`                                   | [`src/components/shiny_text/index.tsx`](./src/components/shiny_text/index.tsx)             |
| `arxatec-ui/offline-banner`    | `OfflineBanner`                               | [`src/components/offline_banner/index.tsx`](./src/components/offline_banner/index.tsx)     |
| `arxatec-ui/icon-emoji-picker` | `IconEmoji`, `IconEmojiPicker`, `isEmojiIcon` | [`src/components/icon_emoji_picker/index.ts`](./src/components/icon_emoji_picker/index.ts) |

`ShinyText` accepts children, `className` for its wrapper and `textClassName` for
its visible text. Its animated overlay is hidden from assistive technology.
The animation CSS is included in the existing `arxatec-ui/styles.css` import.

```tsx
import { OfflineBanner, ShinyText } from "arxatec-ui";

<ShinyText>Preparing response…</ShinyText>;
<OfflineBanner
  isOnline={isOnline}
  labels={{
    offline: "You have no internet connection",
    reconnected: "You're back online",
    close: "Close",
  }}
/>;
```

`OfflineBanner` receives connectivity from the application. It renders offline
feedback with a dismiss button, then shows a reconnect message for three seconds
after an offline-to-online transition. `reconnectedDurationMs` adjusts that time.
Translated copy and `className` are optional; defaults preserve the Spanish UI.

`IconEmoji` renders either a Lucide name or an emoji glyph, with `folder` as the
empty-value fallback. `IconEmojiPicker` is a controlled picker with a custom
trigger, icon/emoji tabs, searchable icon pagination and `onValueChange`:

```tsx
import { IconEmoji, IconEmojiPicker } from "arxatec-ui";

<IconEmojiPicker
  value={icon}
  onValueChange={setIcon}
  locale="en"
  labels={{
    icons: "Icons",
    emojis: "Emojis",
    searchIcons: "Search an icon…",
    searchEmojis: "Search an emoji…",
    emptyIcons: "No icon found.",
    emptyEmojis: "No emoji found.",
    emojiHint: "Select an emoji…",
  }}
>
  <button type="button" aria-label="Choose icon or emoji">
    <IconEmoji value={icon} className="size-5" />
  </button>
</IconEmojiPicker>;
```

It also accepts `align`, `modal` and `disabled`. Copy and emoji-data locale default
to Spanish and can be configured independently. Prop, label and locale types are
exported with the components. The panel width follows text size to accommodate
its twelve columns, padding, scrollbar and borders. Existing `EmojiPickerContent` and
`EmojiPickerFooter` now accept `emptyLabel` to translate their empty state and
selection hint while keeping their previous defaults.
The emoji viewport's scrollbar styling is included in `arxatec-ui/styles.css`,
alongside the animated-text and connectivity-banner styles.

### Files, folders and explorer presentation (0.1.72)

Import these components by name from `arxatec-ui`:

```tsx
import {
  FileTypeIcon,
  FolderIcon,
  FileThumbnail,
  ExplorerGridCard,
} from "arxatec-ui";

<FileTypeIcon
  mimeType="application/pdf"
  fileName="Report.pdf"
  className="size-6"
/>;
<FolderIcon variant="shared" className="size-6" />;
<FileThumbnail
  source={thumbnailUrl}
  isLoading={isLoading}
  isError={isError}
  fallback={<FileTypeIcon mimeType="application/pdf" className="size-14" />}
/>;
```

`FileTypeIcon` is the file-shaped SVG previously named `IconType` in Lawyer
Platform. Its color follows the MIME family; its visible label prefers the
filename extension, then the MIME extension, then a family label such as `FILE`.
Labels are uppercase and limited to four characters. It covers PDF, office
documents, images, video, audio, archives, code, JSON, XML, fonts, databases,
binary files and native Google Workspace formats. Both it and `FolderIcon`
accept standard SVG props and are decorative by default. Pass accessible SVG
props when using an icon without adjacent text.

`FolderIcon` accepts `default`, `shared` and `drive` variants. `FOLDER_VARIANT`,
`FolderVariant`, `getFileKindStyle`, `getFileTypeLabel`, `FILE_KIND_STYLES`,
`FileKind` and `FileKindStyle` are exported from the main package too.

| Components                                                         | Source                                                                                                                       |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `FileTypeIcon`                                                     | [`src/components/file_type_icon/file_type_icon.tsx`](./src/components/file_type_icon/file_type_icon.tsx)                     |
| `FolderIcon`                                                       | [`src/components/folder_icon/index.tsx`](./src/components/folder_icon/index.tsx)                                             |
| `FileThumbnail`                                                    | [`src/components/file_thumbnail/index.tsx`](./src/components/file_thumbnail/index.tsx)                                       |
| `ExplorerGridCard`, `ExplorerRow`, `ExplorerNameCell`              | [`src/components/file_explorer/index.ts`](./src/components/file_explorer/index.ts)                                           |
| `ExplorerGrid`, `ExplorerTable`, `ExplorerPanel`                   | [`src/components/file_explorer/index.ts`](./src/components/file_explorer/index.ts)                                           |
| `ExplorerBreadcrumb`                                               | [`src/components/file_explorer/explorer_breadcrumb/index.tsx`](./src/components/file_explorer/explorer_breadcrumb/index.tsx) |
| `ExplorerEmptyState`, `ExplorerLoadingState`, `ExplorerErrorState` | [`src/components/file_explorer/index.ts`](./src/components/file_explorer/index.ts)                                           |
| `ItemActionsDropdown`, `ItemActionsContextContent`                 | [`src/components/file_explorer/item_actions/index.ts`](./src/components/file_explorer/item_actions/index.ts)                 |

`FileThumbnail` receives a thumbnail URL, loading/error state and a fallback. It
forwards its container ref, displays a skeleton while loading and falls back if
the image fails. A new source resets the image failure state. Fetching signed
URLs, generating PDF previews, cloud permissions and object-URL cleanup belong
to the consumer. These exports do not load PDF or office viewer engines.

Explorer rows and cards receive `id`, `type` (`file` or `folder`), `selected`,
`actions` and their content. `ExplorerAction` supplies the action key, translated
label, icon and callback; hidden actions are omitted. Cards also receive `name`,
`icon`, `preview`, optional path/metadata and pointer or drag handlers. Pass
`actionsLabel` to localize the action-menu trigger. Selection, opening, moving,
deleting and downloading are controlled by consumer callbacks.

`ExplorerBreadcrumb` receives `{ id, name }` items and `onNavigate`; its buttons
support keyboard navigation. `ExplorerTable` receives `ExplorerColumn` entries
and accepts `flow` for content-height tables. Grid, panel and table containers
retain selection/viewport refs, overlay and footer slots. `className` controls
container height and spacing. All component prop types and `EXPLORER_GRID_CLASS`
are also exported from `arxatec-ui`.

### Shared file controls (0.1.73)

Import general components, prop types and interaction hooks from `arxatec-ui`.
FileTypeIcon, FolderIcon, FileThumbnail and the base Explorer surfaces remain
shared presentation primitives. Explorer rows, tables, filters, selection and
empty states have consumers in Documents and Cases.

- ExplorerFilters, ExplorerFilterSelect, ExplorerSelectionBar, ExplorerViewModeToggle and ExplorerItemsLoading live in [file_explorer](./src/components/file_explorer/index.ts).
- ConfirmationDialog and NameInputDialog are controlled general dialogs. Consumers own validation and persistence.
- PanelStatus, InlineErrorMessage and ExplorerSection provide small presentation primitives.
- `PageErrorState` fills the available space in a vertical flex container with a
  heading, description, optional icon, diagnostic code and action. It inherits
  the application's font and uses the theme's text sizes.
- FileViewLoadingState, ViewerFloatingBar, FileDocumentExportDialog and useFileViewLoadingChange are main-package exports independent of viewer engines.

`ExplorerViewModeToggle` receives its value and callback; the consumer owns
preference storage. Filter options, action labels and search copy arrive through
props. ExplorerSelectionBar accepts actions and trailing content.

Generic root hooks include useFilePicker/useFolderPicker for native browser
selection, useAutomaticPages for scroll pagination, useLazyVisible for visibility
and useFileViewLoading for loading propagation.

The MIME renderer FilePublicPreviewRender and getFilePreviewMimeType stay in
`arxatec-ui/file-view/core`; PDF/image/Office engines load dynamically.

Documents product compositions live in Lawyer Platform at
`src/modules/documents/components`: move/conflict dialogs, versions,
sharing and credential fields, detail panels, summary/transcription panels,
public-file layouts, account/quota bars and transfer/toast surfaces. Their types
and support helpers are local too. They are not library exports.

See [shared controls stories](./src/components/documents_controls.stories.tsx)
for explorer, name and confirmation dialogs.

The local candidate is `0.1.73`; the registry check recorded on 2026-10-14
reported `0.1.72`. The sibling platform uses `file:../../arxatec-ui`. After
building this library, refresh it with `pnpm update arxatec-ui --ignore-scripts`.

### Hooks

- **`useDebounce`**

### Types

- **`PaginationState`**: `{ page, limit, total, total_pages }` (useful with `PaginationController`).

### Utilities

- **`cn`**: class merging (`clsx` + `tailwind-merge`).
- Image crop helpers for `ImageCropDialog`.
- **`classNameControl`**: optional **Storybook** control metadata.

## Toasts (Sonner)

Render **`Toaster`** once near the app root and call `toast(...)` per the **sonner** docs.

## Maps (Leaflet)

```ts
import "leaflet/dist/leaflet.css";
```

## Developing this repo

The shadcn CLI is pinned as a development dependency. From this repository, use
`pnpm exec shadcn info` to inspect the configuration or
`pnpm exec shadcn add <component> --dry-run` to preview an addition. The existing
components live in `src/components`; library consumers do not install the CLI.

| Command                | Description                    |
| ---------------------- | ------------------------------ |
| `npm run dev`          | Vite playground (style guide). |
| `npm run storybook`    | Storybook on port 6006.        |
| `npm run build:lib`    | Build `dist/` for npm.         |
| `npm run build`        | Playground production build.   |
| `npm run lint`         | ESLint.                        |
| `pnpm test:components` | Component unit tests.          |

For local integration checks, build and pack this library, then install the
tarball in an isolated copy of `arxatec-lawyer-platform`. React, React Hook Form
and Tiptap continue to resolve through the consumer's peer dependencies.

Source candidate `0.1.78` includes the Word preview added in `0.1.77`; the registry check on 2026-10-30 reported `0.1.75`.
After publication from clean `main`, update consumers with
`pnpm update arxatec-ui@0.1.78`. A temporary tarball dependency must stay in the isolated
validation copy.

Publishing to npm requires **2FA**; use `npm publish --otp=...` when prompted.

## License

MIT. See [LICENSE](./LICENSE).

## File-view engines on demand (0.1.69)

Existing `arxatec-ui/file-view` exports remain compatible. Applications that need
bounded startup downloads should use the lightweight shell and lazy engines:

```tsx
import {
  FileViewSheet,
  configureFileViewPdfWorker,
} from "arxatec-ui/file-view/core";
import { lazyFileViewer } from "arxatec-ui/file-view/lazy";
import type { FilePdfViewerProps } from "arxatec-ui/file-view/pdf";

configureFileViewPdfWorker(localHashedWorkerUrl);
const PdfViewer = lazyFileViewer<FilePdfViewerProps>(() =>
  import("arxatec-ui/file-view/pdf").then(({ FilePdfViewer }) => ({
    default: FilePdfViewer,
  })),
);
```

Engine entries under `/file-view/` are `pdf`, `image`, `office`, `code`, `template`,
`docx`, `xlsx`, `pptx`, `audio`, `video`, `summary` and `transcription`. The core does not
import PDF or another engine. HEIC conversion loads `heic2any` only for HEIC.
The Office engine routes Excel to `FileXlsxPreviewViewer` and DOCX to the local
Word renderer. DOC and ODT use that renderer when a `convertToDocx` callback is
supplied. Legacy DOC/ODT consumers without a converter retain the Office Online embed,
which requires a publicly accessible URL. Loading and download callbacks retain
their API.
The wrapper loads without adding loading, error or retry controls. Loading
callbacks reach the existing parent sheet; a failed load ends its pending state.
Closing and reopening the sheet allows another load attempt.

In source candidate `1.0.0`, preview errors share a centered
`FileViewErrorState` with an icon, title and description. Its `StatusMessage`
uses the white color variant and a plain appearance without a card, border or
background. Available retry actions remain; error states no longer show a
download button. Downloads in the normal viewer controls remain available.
The component accepts optional `title`, `description`, `icon`, `actions` and
`className`; loading, empty and unsupported states remain separate.

### Floating video and source controls (candidate 0.1.96)

`FileVideoPlayer` (`/file-view/video`) and `FileSourceViewer` /
`FileSourceFileViewer` (`/file-view/code`) use the same solid floating toolbar as
PDF and image previews. Existing props remain compatible; optional `labels` and
`className` customize copy and the outer surface.

Video preserves the complete frame at every width, without a floating file-name
badge. Its toolbar groups play/pause,
seeking, current/total time, volume, original download and fullscreen. Controls
fade after 2.5 seconds without input, during playback and while paused. Pointer
motion, touch, clicks, wheel, focus and keys reveal them; held pointer gestures
keep them visible until release. The central play button and tooltips follow
the same visibility. Focus
the viewer to use Space/K, left/right arrows (five seconds), M and F. Sliders and
buttons keep their own keyboard behavior.

Source preview follows light/dark theme changes and shows only the code, line
numbers and floating toolbar, with regular text weight and no header or gutter
divider. Numbering continues through at least 100 lines, including empty files,
and reserves at least 20 empty lines after the file. The count also follows the
visible viewer height and current text size. These visual rows
are excluded from copying, downloading, text selection and screen readers.
It scrolls with the kit's `ScrollArea`. Its toolbar adjusts text
size and line wrapping, copies the original text and downloads the file. Both
source components accept an optional async `onDownload` callback. By default,
`FileSourceFileViewer` downloads the original File bytes; `FileSourceViewer`
downloads its text content as UTF-8. Loading callbacks continue to reach the
parent sheet.

In candidate `0.1.96`, the Word, Excel and PowerPoint engines also accept
optional `labels` and `className`. Labels override the existing defaults;
format-specific label types are exported from each engine entry. Preview adapters
and sheets accept `className` for their outer surface.

### Word preview from a file or URL (0.1.77)

```tsx
import { FileDocxPreviewViewer } from "arxatec-ui/file-view/docx";
import type { FileWordDocumentConverter } from "arxatec-ui/file-view/core";

// Supply your authenticated application service for DOC and ODT conversion.
const convertToDocx: FileWordDocumentConverter = convertWordFile;

<FileDocxPreviewViewer
  url={signedUrl}
  fileName="Contrato.odt"
  convertToDocx={convertToDocx}
  onDownload={downloadOriginal}
  onLoadingChange={setLoading}
/>;

<FileDocxPreviewViewer file={localFile} convertToDocx={convertToDocx} />;
```

Pass either `file` or `url`. Remote sources must permit browser fetching (CORS);
the URL, including signed parameters, is passed intact. DOCX renders directly.
For DOC/ODT the converter receives the original `File` and `{ signal }`, and must
return a real DOCX `Blob`. The kit owns no business API or persistence. A stable
application callback should forward cancellation to its upload/conversion request.
The original source remains the default download; `onDownload` can renew its URL.

`convertToDocx` is also accepted by `FileOfficeViewer`, `FileSimplePreviewRender`,
`FileSimplePreviewSheet`, `FileUrlPreviewRender`, `FileUrlPreviewSheet` and
`FilePublicPreviewRender`. The direct Word viewer reports an error when a DOC/ODT
converter is missing; it does not pretend to render legacy bytes as DOCX.

Loading covers download, conversion, document rendering, fonts and image decode.
`loadingOverlay` replaces the default loader, and `isPending`, `isError`, `onError`
and `onLoadingChange` integrate with application state. Errors offer retry and
original download. A source change or close aborts network/conversion work and
discards late renders. Pages fit the available width and retain zoom and scrolling.
In source candidate `0.1.83`, Word and PDF pages use `border border-border` and
`rounded-md` corners without a page shadow. Both viewers use the kit's `ScrollArea`
with vertical and horizontal scrollbars, including when zooming into a document.
In source candidate `0.1.97`, a floating outline appears when Word heading styles
or PDF bookmarks are available. It preserves title/subtitle levels, marks the
current section during scrolling and opens a scrollable list on hover.

Document styles are isolated in a Shadow DOM. Embedded HTML altChunks are disabled
and active hyperlink schemes are removed. This is a preview engine, not an editor
or a Word pagination guarantee: test tables, fonts, headers and long documents
against your own files. Storybook includes a bundled two-page fixture, local-file
and URL paths, loading, invalid-document and upload playground stories.

### Excel preview from a file or URL

```tsx
import { FileXlsxPreviewViewer } from "arxatec-ui/file-view/xlsx";
import type { FileSpreadsheetConverter } from "arxatec-ui/file-view/core";

const convertToXlsx: FileSpreadsheetConverter = convertSpreadsheetFile;

<FileXlsxPreviewViewer file={localFile} convertToXlsx={convertToXlsx} />;
<FileXlsxPreviewViewer
  url={signedUrl}
  fileName="Presupuesto.xls"
  convertToXlsx={convertToXlsx}
  onDownload={downloadOriginal}
  onLoadingChange={setLoading}
/>;
```

Pass either `file` or `url`. Both paths use the same worker, document model and
virtualized grid; neither uses Microsoft Office Online. Remote URLs must allow
browser fetching (CORS), and signed parameters are preserved. Filenames and MIME
types both identify XLS/XLSX, including sources with a generic MIME type.

XLSX renders directly. For XLS, `convertToXlsx` receives the original `File` and
`{ signal }` and returns an XLSX `Blob` from the application's conversion service.
The kit contains no workspace, authentication or service URL. Existing consumers
without a converter get a labeled basic XLS preview in the same grid. A failed
conversion offers retry; original download remains available in a successfully opened viewer.

The read-only preview retains sheet names, cell coordinates, saved formula
results, number/date/currency formats, fonts, colors, borders, alignment, row and
column dimensions, hidden rows/columns and merged cells. Hidden sheets are omitted.
Formulas are not recalculated; those without saved results display the formula
with a notice. Charts, drawings, conditional formatting and exact Excel layout
are outside this preview contract. Rich text is displayed as plain cell text.

The grid includes empty rows and columns beyond the document's populated range,
including completely empty worksheets. It starts with at least 100 rows and
26 columns and expands near the scroll edges while keeping cells virtualized;
these extra cells do not alter the workbook or its download.
Default cell backgrounds, text, grid lines and headers follow the application's
light/dark theme. Neutral black/white formatting on plain cells follows the same
tokens; explicit colored fills and their font colors remain those of the file.
Theme changes apply immediately without parsing the workbook again.

Select a cell, drag a rectangular range, or extend it with Shift+click or
Shift+arrow keys. Arrow keys navigate visible cells; Ctrl/Cmd+A selects the used
range, Ctrl/Cmd+Home/End navigates its bounds, and Escape clears selection.
Copy with Ctrl/Cmd+C or the viewer's copy button, then paste into Excel, Sheets
or another application. Touch users can extend a range with its corner handle.

The clipboard includes tab-separated display values and an HTML table, preserving
line breaks, empty positions and merged cells. Hidden axes are omitted, and values
come from the workbook model even when their cells are outside the virtual viewport.
Copying is limited to 500,000 visible cells per range. The grid remains read-only;
selection and copying do not modify the original file. Storybook's `CopiarYPegar`
story includes a text field for trying native copy/paste.

`convertToXlsx` also passes through `FileOfficeViewer`, `FileSimplePreviewRender`,
`FileSimplePreviewSheet`, `FileUrlPreviewRender`, `FileUrlPreviewSheet` and
`FilePublicPreviewRender`. Public Excel previews can use their authorized blob URL.
The application supplies a share-specific converter for legacy XLS; it must
validate the share independently of any private workspace session.

The viewer speaks Spanish by default. In source candidate `1.4.1`, mount one
`SpreadsheetLabelsProvider` with the texts in the active language. It reaches every
Excel viewer below it, also the ones that `FileOfficeViewer`, `FileSimplePreviewRender`,
`FileUrlPreviewRender` and `FilePublicPreviewRender` open on their own. The `labels`
prop of a single `FileXlsxPreviewViewer` wins over the provider:

```tsx
import { SpreadsheetLabelsProvider } from "arxatec-ui/file-view/core";

<SpreadsheetLabelsProvider labels={labels}>
  <App />
</SpreadsheetLabelsProvider>;
```

`copyLimit` and `copyBlocked` explain why a copy failed. Without them the viewer
shows `copyError`.

Loading, retry, zoom, sheet selection and original download are shared between
sources. Closing or changing the source aborts requests and terminates the worker.
The conservative preview budget is 20 MiB input, 40 MiB converted output,
500,000 normalized cells (including styled empty cells) and 30 seconds of parsing. Parser engines are bundled
in a deferred, self-contained worker, with notices in
`dist/assets/spreadsheet-licenses.txt`. Storybook includes local/URL parity,
styled fixtures, converted/basic XLS, a large sheet and an upload/URL playground.

### Advanced editable Excel workbook (1.2.0)

```tsx
import {
  FileXlsxDocumentEditor,
  type SpreadsheetEditorHandle,
} from "arxatec-ui/file-view/xlsx";

const editorRef = useRef<SpreadsheetEditorHandle>(null);

<FileXlsxDocumentEditor
  ref={editorRef}
  file={file}
  labels={labels}
  advancedLabels={advancedLabels}
  currencyFormat={'"S/ "#,##0.00'}
  onReady={setReady}
  onChange={setRevision}
/>;

const bytes = await editorRef.current!.save();
```

The 1.1.0 props, ref and callbacks remain compatible. Applications own permissions,
translated copy, persistence and document-level controls. `save()` returns XLSX
bytes, `flush()` waits for local requests and submitted work, and `saveRecovery()`
exports readable local content when calculation or synchronization cannot finish.
Changing the input `File` starts a new session. `onChange` includes uncommitted
cell input; `getRevision()` commits that input before returning its revision.
Closing releases the worker and media URLs.

The editor uses the compact Home/Insert/Data ribbon. Home exposes font, alignment,
number precision and cell actions; Insert separates links/images from charts and
pivots; Data exposes row/column structure and dimensions. Visible captions remain
localized while descriptive accessible names stay stable. Search and the address
box navigate the current sheet, including virtual cells, without editing it.
Navigation retains stable selection identities and publishes real presence when a
collaboration port exists. Classic read-only previews use their own larger limits;
core-backed workbooks retain the engine's 20,000×512 address budget.

`appearance="light"` opts into the light spreadsheet surface used by the product's
reference design, including its portaled controls. The default `"inherit"` keeps
consumer theme behavior. The viewer, editor and Office adapter accept it. Selection
uses its own blue accent, independently of the consumer's primary action color.
Sheet actions keep pending state, reject duplicate submits and navigate only after
acceptance; accepted creation can await the next projection. Keyboard Escape
cancels a formula draft and focus can move to its cancel control without saving.
Literal numeric/boolean/date/formula text retains its explicit input escape.

`toolbarActions` accepts consumer-owned content inside the floating toolbar.
It replaces the default download action while keeping zoom and selection-copy
controls. Applications can compose presence, connection state and editing actions
without putting authentication or document services into the viewer. Without
this slot the existing standalone toolbar remains unchanged.

The browser owns a persistent worker for parsing, mutations, formula calculation,
charts, pivot reports and local export. The main thread renders a virtualized
projection and applies cell patches. The private portable engine also runs in
Service for authoritative validation and durable materialization; no workbook
state is uploaded by this component without a consumer callback. Startup imports
remain independent of this deferred `/file-view/xlsx` entry.

| Surface               | Available behavior                                                                                                                 |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Cells and formulas    | Typed values, formula bar, TSV paste, automatic formula results, named references, links and safe merge/unmerge                    |
| Formatting            | Font, emphasis, colors, alignment, wrap, number/date/percentage/currency formats, borders and row/column dimensions                |
| Sheets and structure  | Add, rename, duplicate, reorder, delete and show/hide sheets; insert/remove rows or columns; sort a selected range                 |
| Images                | Insert PNG/JPEG, move, resize and remove; description updates through object operations                                            |
| Charts                | Native column, bar, line, pie, area and scatter charts; edit source/title/size, move and remove                                    |
| Pivot tables          | Select source/destination, rows/columns, multiple sum/count/average/min/max measures, typed value-list filters, refresh and remove |
| Collaboration adapter | Stable cell/range identities, canonical replay, pending batches, read-only mode and presence overlays                              |

Double-click, Enter, F2 or typing starts cell editing. Enter/Tab commits, Escape
cancels, and Delete/Backspace clears selected values without clearing formats.
While entering a formula, click a cell where an operand is expected to insert its
reference, or drag across cells to insert a range such as `E4:E5`. Typing an operator
continues the expression; Enter submits it to the original editing cell. The name
box shows the complete rectangular selection. Quoted formula text and read-only
selection do not enter this reference mode. Non-contiguous multi-area selection
and automatic function completion are not provided.
A draft captures the cell identity when editing starts, so a remote insertion
cannot redirect it to a different cell. The formula bar retains uncommitted input
through remote changes. Pivot output is owned by its report: ordinary edits or
structural changes cannot overwrite it. Report growth that would collide with
another value leaves the previous report intact and offers recovery export.

For shared editing, pass a `SpreadsheetCollaboration` port and optional `peers`.
The consumer supplies `initial`, `submit` and `subscribe`, and handles pending,
busy, selection and error callbacks. `submit` resolves only after a durable
server ACK. Frames can include a compacted snapshot and confirmed IDs; ACK IDs
must remain confirmed even when there are no delta updates. Keep transaction IDs,
bytes, range anchors, formula references and paste destination IDs unchanged on
retry. The consumer performs authentication, authorization, admission and
reconnect repair. `readOnly` uses the same projection without editing controls.
Cell and formula drafts wait for local worker acceptance before closing. Dirty
drafts keep their stable target during read-only/disconnect transitions; only
their current owner can clear them. A revision counts queued local intent and
does not prove durable persistence. `flush()` waits for the draft and outgoing
work and rejects on failure or unconfirmed batches.

Normal download never substitutes recovery automatically. The explicit recovery
action is required when synchronization has failed; normal export rejects that
failure. The recovery
action names its file `*.recovery.xlsx` and exports accepted local workbook state,
including pending batches, without applying or clearing text still being edited.
Copy that text separately or confirm it before a normal save. Recovery may keep
pending calculation and the last successful pivot report; it is not a server ACK.
The complete engine contract is in [engine/README.md](src/components/file_view/components/xlsx_preview_viewer/engine/README.md).

The core limits input to 20 MiB, 50 sheets, 20,000 rows, 512 columns and 100,000
initialized cells, including styled empty cells. Each transaction has at most
1,000 operations and an aggregate 100,000-cell budget. Pivot sources share a
100,000-cell budget. ZIP expansion is streamed and bounded before parsing;
`ReadableStream` and `DecompressionStream` with `deflate-raw` are required.
PNG/JPEG files have separate byte, dimension and pixel limits. There are at most
40 distinct active image parts and 32 MiB of image bytes; up to 100 image
placements can reuse those parts. Import counts all original image parts,
including unreferenced ones. Transactions enforce the active-part budget before
acceptance. Service tests also exercise materialization at this boundary.
Worker requests
have a 30-second deadline. Service applies its own upload/extraction limits.

Native formula expressions, charts, pivot caches, images and relationships are
written as standard OOXML. Identity metadata is supplemental. Data connections
and query tables are preserved without refreshing their sources. Empty autofilter
ranges, hidden dimensions and frozen view metadata survive export and structural
changes; the browser grid does not yet implement frozen panes or sheet autofilter
criteria. Protected workbooks/sheets, native autofilter criteria, unsupported
chart layouts, native structured tables, advanced pivot filters/grouping, slicers, VML, macros and embedded
objects reject editing. Consumers can retain the authorized read-only preview.
XLS remains read-only. Formula and visual compatibility are limited to supported
features; this is not a complete implementation of Microsoft Excel.

Stories include `XlsxDocumentEditor/BasicWorkbook`, `AdvancedWorkbook`,
`AdvancedReadOnly` and an unsupported-file state. The advanced synthetic workbook
contains a cross-sheet formula, image, native chart and pivot table, and supports
save and reopen in memory.

### PowerPoint preview from a file or URL (0.1.85)

```tsx
import { FilePptxPreviewViewer } from "arxatec-ui/file-view/pptx";

<FilePptxPreviewViewer
  url={signedUrl}
  fileName="Presentación.pptx"
  onDownload={downloadOriginal}
  onLoadingChange={setLoading}
  onError={reportPreviewError}
/>;

<FilePptxPreviewViewer file={localPptOrPptx} />;
```

Pass either `file` or `url`. Both sources use the same `FilePptxPreviewViewer`,
parser, slide surface, controls and loading/error lifecycle. Only byte acquisition
differs: reading the local File or fetching the URL. PPTX and legacy binary PPT are read locally;
no Office service or conversion server receives the presentation. URLs must allow
browser fetching (CORS); signed parameters are preserved. Office, simple, URL and
public previews route presentations to this engine, and public previews prefer
authorized object URLs. `resolvePresentationFormat` and the viewer's prop type
are also available from `/file-view/core` without importing the engine.

The viewer shows one slide, with a thumbnail rail on desktop and a bottom strip on
mobile. Changing slides uses a short directional
fade/slide transition and keeps the previous slide visible until the incoming
images are decoded. It respects
`prefers-reduced-motion`; navigation does not reopen the file loading overlay.
It provides previous/next, a slide counter, fit, zoom, original download,
internal slide links and arrow/Page Up/Page Down/Home/End navigation. Hidden slides
remain accessible and are marked in the strip. Main content and thumbnails use
isolated styles and distinct SVG IDs. The kit theme affects controls and borders;
the presentation retains its own backgrounds, colors, fonts and geometry.

Thumbnails start collapsed. The toolbar shows or hides them with a short
fade and size transition, horizontal on desktop and vertical on mobile, without
losing the current slide or zoom. It respects `prefers-reduced-motion`. Closed
thumbnails are hidden from keyboard navigation and assistive technology; their
content mounts on first opening and retains its scroll position on later toggles.
Presentation mode fits the current slide to the entire viewer area and hides
thumbnails. Previous/next, the counter and exit controls float over the top of
the slide area. The slide has no surrounding padding, border or corner rounding
in this mode; differing aspect ratios use centered letterboxing on a black canvas.
The controls fade away after 2.5 seconds of inactivity. Pointer movement, touch
or keyboard activity reveals them; hovering or focusing their buttons keeps them
visible. Keyboard focus can reach the controls while they are faded out. This
fade respects reduced motion and does not change the slide's size or position.
It requests browser fullscreen; when fullscreen is unavailable or denied, the
same presentation layout remains usable within the viewer. Escape or the exit
button restores the previous zoom and thumbnail preference. Arrow keys and
Page Up/Page Down/Home/End still work; Space advances and Shift+Space goes back
while the slide surface has focus. Native fullscreen exits and source changes
also release presentation mode.

`ViewerFloatingBar` accepts `placement="top"` for upper overlays; its default
placement is at the bottom.

`isPending`, `isError`, `loadingOverlay`, `onError` and `onLoadingChange` follow the
Word viewer's contract. Initial loading includes reading, embedded fonts and slide
images; thumbnails load as they enter the viewport. Source changes and close abort
fetches, discard late work and release image URLs and registered font faces. Errors
offer retry and original download; no external viewer is opened automatically.

Presentation content remains static: playback of the file's authored transitions
and animations, media playback and editing are outside
this version. Media use their saved posters, and legacy
charts/OLE use saved previews when present. Unavailable objects show a placeholder.
Compressed embedded fonts are decoded with `mtx-decompressor`; missing or damaged
fonts use browser fallbacks, which can change wrapping. SmartArt, 3D and proprietary
effects have format-specific limits; compare important decks with their originals.
Protected presentations report an error; no password form is included.

The engine uses `@web-ppt/core` behind an internal adapter. SVG/HTML is sanitized
with DOMPurify; active content and external resources are blocked. External links
allow HTTP(S), mail and telephone schemes and use `noopener noreferrer`.
Dependency notices are included in `dist/assets/presentation-licenses.txt`.
Storybook includes original PPTX/PPT fixtures, a 4:3 variant, local and remote
sources, an embedded preview to exercise fullscreen, loading, invalid input,
public authorized bytes and an upload playground.

`FileViewSheet` accepts `lazyPanels?: boolean`, default `false`. Set it to `true`
to mount only the initial panel and mount each other panel on its first visit.
Visited panels remain mounted, preserving edits, annotations and zoom, until
close or `fileKey` changes. `onActiveTabChange` reports the active panel. Render
callbacks receive `isActive`; query consumers should use it to pause summary and
transcription reads. Hidden-panel loading must not replace the active panel.

Configure a local hashed PDF worker before opening PDF. Configuration itself is
lightweight; deferred setup respects it and later configuration updates it. Match
the worker version exactly to `pdfjs-dist` resolved by this package's `react-pdf`.
The worker URL can use web/PWA origin or Electron `app://arxatec`. Build consumers
with the package's worker setup marked as a side effect. PDF and image viewers
forward `onLoadingChange` until their content is ready.

Import `arxatec-ui/styles.css` once. Font faces retain ArxatecSans (400–700,
normal/italic), Cormorant Garamond (300–700, normal/italic) and JetBrains Mono
(100–800, normal/italic), with local licensed assets and `font-display: swap`. They
download only when matching content uses them; omit fonts from PWA precache and cache
requested faces at runtime. Consumers share `react-hook-form`, `@tiptap/core` and
`@tiptap/react` as peers alongside React and React Query.

`ArxatecSans` is [Instrument Sans](https://github.com/Instrument/instrument-sans)
1.000, under the SIL Open Font License (`instrumentsans-OFL.txt`, next to the
files). It differs from the original in its width (94 instead of 100), its word
space (221 units instead of 188) and the space at each side of the middle dot
(37 units instead of none). Repeat those changes when updating it. Only Latin
characters are included; other alphabets use the system typeface. Its bullet is a
small square and browsers hide passwords with it, so `base.css` gives a password
field with content the round one of Verdana.

The interface only uses weights 400 and 500 (`font-normal` and `font-medium`). The
files go up to 700 for the bold text of documents: what a person formats in
`RichTextEditor`, and what Word, PowerPoint and Excel files contain. Bold in
`DescriptionMarkdownEditor` is 500. In `.prose` it is 500 too, and `prose-strong:*`
or `prose-headings:*` on the element can change it.

Publication requires a clean-main publish. The platform applies
a seven-day minimum release age to external dependencies and explicitly exempts
all versions of `arxatec-ui`; validate a tarball in isolation before a registry
consumer update.

## Product composition boundary

Contact and calendar product compositions belong to Lawyer Platform in
`src/modules/<module>/shared/presentation`. Document product components and their
supporting helpers belong to `src/modules/documents/components`.
They compose the general controls provided by this package, and their screen
changes are delivered with the application. Icons, thumbnail presentation, shared
explorer primitives and generic file viewers remain in this kit.
The `Calendar` date-picker primitive remains part of this kit.

### Local 1.2 workbook compatibility and reading controls

The editor and read-only XLSX viewer accept
`renderToolbar({ scale, setScale, onDownload })` for application-owned reading
controls. It replaces the default floating controls while native keyboard cell
copy remains available. `toolbarActions` retains its existing additive behavior.
URL previews accept a logical `sourceId` and optional `revision`. A rotated URL
revalidates bytes without reparsing identical content or remounting the workspace;
changed content, file identity, access failures and aborted requests remain distinct.

The [portable core](src/components/file_view/components/xlsx_preview_viewer/engine/README.md)
uses compiled compatibility profiles for workbook location metadata, externalBook
links/names and simple native shape/picture preservation. External data is never
fetched. Affected formulas keep typed caches and report pending external
calculation; shapes remain in downloads but are not drawn in the grid.
`onUnsupportedFeature` provides typed operation diagnostics. Unknown MC content,
macros and unsupported transformations remain blocked. This candidate is local;
these contracts do not update a registry consumer by themselves.

The local 1.2 candidate also edits supported original PNG/JPEG pictures in mixed
shape drawings: move within their sheet, resize and remove while retaining native
anchor type, offsets, crop, IDs and stacking order. Native geometry supersedes old
placeholder dimensions in identity metadata. Shape, rotation and mirror editing
remain unsupported; unsafe axes, sheet and chart transformations keep their guards.
Picture updates/removals emitted by the UI require an existing object, preventing
a late operation from restoring an image deleted by another author. Both browser
and Service must use the matching private core 0.1.4. Pixel placement follows the
grid's row/column metrics and does not certify every font or native Excel layout.

The editor selects pictures with a visible frame and eight resize handles.
Picture movement stores pixel offsets within cells and keeps its preview until
the local worker accepts the operation. Arrow keys move selected pictures by one
pixel (Shift: ten); chart arrows move by cells. Delete requires the selected
object to still exist. The size panel opens with the current dimensions and
closes only after acceptance.

The formula bar and direct cell editing use the first anchored cell of a
rectangular selection as their destination. AutoSum prepares `SUM` in the first
empty, unmerged cell below the selected range, or infers adjacent numbers above
or to the left of an empty result cell. It never overwrites occupied cells.
The function picker offers SUM, AVERAGE, MIN, MAX and COUNT. Prepared formulas
remain drafts until confirmation; the helper identifies the result cell and
warns about direct circular references. Draft ownership and qualified references
remain attached to the original sheet when the visible sheet changes.
