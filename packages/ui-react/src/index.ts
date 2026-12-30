import * as React from 'react';
import { createComponent, type EventName } from '@lit/react';
import { CmButton, CmButtonGroup, CmTextField, CmCheckbox, CmRadio, CmRadioGroup, CmToggle, CmSelect, CmSearch, CmCombobox, CmGlobalSearch, CmCommandPalette, CmDatePicker, CmDateRangePicker, CmTimePicker, CmFileUpload, CmSlider, CmCodeField, CmMediaGallery, CmColorField, CmColorPicker, CmSignatureField, CmOptionGroup, CmSegmentedControl, CmTag, CmBadge, CmCard, CmBanner, CmIcon, CmPageHeader, CmActionBar, CmSaveBar, CmInfoPanel, CmInfoItem, CmAccordion, CmEmptyState, CmSkeleton, CmSkeletonDisplay, CmComment, CmCommentBox, CmTimeline, CmTimelineItem, CmSmartTip, CmSmartTips, CmSetupGuide, CmSetupStep, CmStepper, CmMessageThread, CmMessage, CmMessageComposer, CmMessageActivity, CmConfirmation, CmPagination, CmStatusTabs, CmTableHeader, CmDataTable, CmResourceList, CmResourceItem, CmNestedList, CmNestedItem, CmReportTile, CmReportTiles, CmNavItem, CmSideNavigation, CmHeaderBar, CmBottomNavigation, CmMobileMenu, CmFlashOfferBar, CmLinkTabs, CmAppCard, CmModal, CmSidePanel, CmFilterPanel, CmMenuItem, CmActionMenu, CmAccountMenu, CmSparkline, CmChart, CmDonutChart, CmBarList, CmAmount, CmMoneyTile, CmAgingBar, CmLedger, CmReportTable, CmLineItems, CmTotals, CmDocumentView, CmMatchPanel, CmBottomSheet, CmNotificationPanel, CmNotificationItem, CmAvatar, CmThumbnail, CmTooltip, CmToast, CmToastRegion, CmSpinner, CmAgent, CmProgressBar, CmStack, CmGrid, CmLayout, CmLayoutSection, CmPage, CmAppFrame, CmMetric, CmBoard, CmBoardColumn, CmBoardCard, CmCalendar, CmCalendarEvent } from '@commmerce/ui';
import type { LedgerRow, ReportRow, LineItemsChangeDetail, CloseReason, FilterValues, MenuItem, NotificationItem, ToastDismissReason, GlobalSearchGroup, GlobalSearchItem, CommandPaletteGroup, CommandPaletteItem, BoardMoveDetail, CalendarMoveDetail, CalendarRange, CalendarAddDetail, MediaGalleryItem, MediaReorderDetail } from '@commmerce/ui';
// Every public type of @commmerce/ui (event details such as MenuItem, CloseReason, NavItem, FilterValues, option and
// column shapes), so React code never has to import types from the element package itself (review R50).
export type * from '@commmerce/ui';
export { showToast, configure, setStrings, resetStrings, getDefaultStrings, formatNumber, formatDate, undoable } from '@commmerce/ui';
import type { NavItem, DataTableColumn, DataTableRow } from '@commmerce/ui';

export const Button = createComponent({ tagName: 'cm-button', elementClass: CmButton, react: React });

export const ButtonGroup = createComponent({
  tagName: 'cm-button-group',
  elementClass: CmButtonGroup,
  react: React,
  events: { onOverflowChange: 'cm-overflow-change' as EventName<CustomEvent<{ hidden: HTMLElement[] }>> },
});

export const TextField = createComponent({
  tagName: 'cm-text-field',
  elementClass: CmTextField,
  react: React,
  events: {
    onInput: 'input' as EventName<InputEvent>,
    onChange: 'change' as EventName<Event>,
  },
});

export const Checkbox = createComponent({
  tagName: 'cm-checkbox',
  elementClass: CmCheckbox,
  react: React,
  events: { onChange: 'change' as EventName<Event> },
});

export const RadioGroup = createComponent({
  tagName: 'cm-radio-group',
  elementClass: CmRadioGroup,
  react: React,
  events: {
    onChange: 'change' as EventName<Event>,
    onInput: 'input' as EventName<Event>,
  },
});

export const Radio = createComponent({ tagName: 'cm-radio', elementClass: CmRadio, react: React });

export const Toggle = createComponent({
  tagName: 'cm-toggle',
  elementClass: CmToggle,
  react: React,
  events: { onChange: 'change' as EventName<Event> },
});

export const Select = createComponent({
  tagName: 'cm-select',
  elementClass: CmSelect,
  react: React,
  events: {
    onChange: 'change' as EventName<Event>,
    onInput: 'input' as EventName<Event>,
  },
});

export const Search = createComponent({
  tagName: 'cm-search',
  elementClass: CmSearch,
  react: React,
  events: {
    onInput: 'input' as EventName<Event>,
    onChange: 'change' as EventName<Event>,
    onSearch: 'cm-search' as EventName<CustomEvent<{ value: string }>>,
    onFilter: 'cm-filter' as EventName<CustomEvent>,
  },
});

export const Combobox = createComponent({
  tagName: 'cm-combobox',
  elementClass: CmCombobox,
  react: React,
  events: {
    onChange: 'change' as EventName<Event>,
    onInput: 'input' as EventName<Event>,
    onSearch: 'cm-search' as EventName<CustomEvent<{ query: string }>>,
    onCreate: 'cm-create' as EventName<CustomEvent<{ value: string }>>,
  },
});

export const GlobalSearch = createComponent({
  tagName: 'cm-global-search',
  elementClass: CmGlobalSearch,
  react: React,
  events: {
    onSearch: 'cm-search' as EventName<CustomEvent<{ query: string }>>,
    onSelect: 'cm-select' as EventName<CustomEvent<{ href: string; item?: GlobalSearchItem; group: GlobalSearchGroup }>>,
  },
});

export const CommandPalette = createComponent({
  tagName: 'cm-command-palette',
  elementClass: CmCommandPalette,
  react: React,
  events: {
    onSearch: 'cm-search' as EventName<CustomEvent<{ query: string }>>,
    onSelect: 'cm-select' as EventName<CustomEvent<{ item?: CommandPaletteItem; group: CommandPaletteGroup; href?: string }>>,
    onOpen: 'cm-open' as EventName<CustomEvent>,
    onClose: 'cm-close' as EventName<CustomEvent<{ reason: CloseReason }>>,
    onClosed: 'cm-closed' as EventName<CustomEvent>,
  },
});

export const DatePicker = createComponent({
  tagName: 'cm-date-picker',
  elementClass: CmDatePicker,
  react: React,
  events: {
    onChange: 'change' as EventName<Event>,
    onInput: 'input' as EventName<Event>,
  },
});

export const DateRangePicker = createComponent({
  tagName: 'cm-date-range-picker',
  elementClass: CmDateRangePicker,
  react: React,
  events: {
    onChange: 'change' as EventName<Event>,
    onInput: 'input' as EventName<Event>,
  },
});

export const TimePicker = createComponent({
  tagName: 'cm-time-picker',
  elementClass: CmTimePicker,
  react: React,
  events: {
    onChange: 'change' as EventName<Event>,
    onInput: 'input' as EventName<Event>,
  },
});

export const FileUpload = createComponent({
  tagName: 'cm-file-upload',
  elementClass: CmFileUpload,
  react: React,
  events: {
    onChange: 'change' as EventName<Event>,
    onReject: 'cm-reject' as EventName<CustomEvent<{ files: File[] }>>,
    /** Since 1.6: the merchant cancelled a file's upload (`setProgress`). */
    onCancel: 'cm-cancel' as EventName<CustomEvent<{ file: File }>>,
  },
});

/** A number or a range picked on a track, such as a price filter (since 1.28.0). */
export const Slider = createComponent({
  tagName: 'cm-slider', elementClass: CmSlider, react: React,
  events: {
    onInput: 'input' as EventName<Event>,
    onChange: 'change' as EventName<Event>,
  },
});

/** A one-time code in separate boxes, with SMS autofill on phones (since 1.28.0). */
export const CodeField = createComponent({
  tagName: 'cm-code-field', elementClass: CmCodeField, react: React,
  events: {
    onInput: 'input' as EventName<Event>,
    onComplete: 'cm-complete' as EventName<CustomEvent<{ value: string }>>,
  },
});

/** The images block of a product editor: reorder, set the main image, add and remove (since 1.28.0). */
export const MediaGallery = createComponent({
  tagName: 'cm-media-gallery', elementClass: CmMediaGallery, react: React,
  events: {
    onAdd: 'cm-add' as EventName<CustomEvent<{ files: File[] }>>,
    onReject: 'cm-reject' as EventName<CustomEvent<{ files: File[]; reasons: string[] }>>,
    onReorder: 'cm-reorder' as EventName<CustomEvent<MediaReorderDetail>>,
    onRemove: 'cm-remove' as EventName<CustomEvent<{ id: string; item: MediaGalleryItem; index: number }>>,
    onAltEdit: 'cm-alt-edit' as EventName<CustomEvent<{ id: string; item: MediaGalleryItem; index: number }>>,
    onRetry: 'cm-retry' as EventName<CustomEvent<{ id: string; item: MediaGalleryItem; index: number }>>,
  },
});

export const ColorField = createComponent({
  tagName: 'cm-color-field',
  elementClass: CmColorField,
  react: React,
  events: {
    onChange: 'change' as EventName<Event>,
    onInput: 'input' as EventName<Event>,
    /** Since 1.17: the picker panel added a recent colour. `detail.colors`: the new list, newest first. */
    onRecentChange: 'cm-recent-change' as EventName<CustomEvent<{ colors: string[] }>>,
  },
});

/** Colour picker (since 1.17): brand, recent and palette swatches, opacity, hex/RGB/HSL and gradients. */
export const ColorPicker = createComponent({
  tagName: 'cm-color-picker',
  elementClass: CmColorPicker,
  react: React,
  events: {
    onChange: 'change' as EventName<Event>,
    onInput: 'input' as EventName<Event>,
    onRecentChange: 'cm-recent-change' as EventName<CustomEvent<{ colors: string[] }>>,
  },
});

/** Signature field (since 1.4). `onChange` is `cm-change`: its `detail` is `{ value, empty, mode }`. */
export const SignatureField = createComponent({
  tagName: 'cm-signature-field',
  elementClass: CmSignatureField,
  react: React,
  events: {
    onChange: 'cm-change' as EventName<CustomEvent<{ value: string; empty: boolean; mode: 'draw' | 'type' }>>,
  },
});

export const OptionGroup = createComponent({
  tagName: 'cm-option-group',
  elementClass: CmOptionGroup,
  react: React,
  events: {
    onChange: 'change' as EventName<Event>,
    onInput: 'input' as EventName<Event>,
  },
});

export const SegmentedControl = createComponent({
  tagName: 'cm-segmented-control',
  elementClass: CmSegmentedControl,
  react: React,
  events: {
    onChange: 'change' as EventName<Event>,
    onInput: 'input' as EventName<Event>,
  },
});

export const Tag = createComponent({
  tagName: 'cm-tag',
  elementClass: CmTag,
  react: React,
  events: { onRemove: 'cm-remove' as EventName<CustomEvent> },
});

export const Badge = createComponent({ tagName: 'cm-badge', elementClass: CmBadge, react: React });

export const Stack = createComponent({ tagName: 'cm-stack', elementClass: CmStack, react: React });
export const Grid = createComponent({ tagName: 'cm-grid', elementClass: CmGrid, react: React });
export const Layout = createComponent({ tagName: 'cm-layout', elementClass: CmLayout, react: React });
export const LayoutSection = createComponent({ tagName: 'cm-layout-section', elementClass: CmLayoutSection, react: React });
export const Page = createComponent({ tagName: 'cm-page', elementClass: CmPage, react: React });
export const AppFrame = createComponent({
  tagName: 'cm-app-frame',
  elementClass: CmAppFrame,
  react: React,
  events: { onMenuToggle: 'cm-menu-toggle' as EventName<CustomEvent<{ open: boolean }>> },
});
export const Card = createComponent({
  tagName: 'cm-card',
  elementClass: CmCard,
  react: React,
  events: { onAction: 'cm-action' as EventName<CustomEvent> },
});

export const Banner = createComponent({
  tagName: 'cm-banner',
  elementClass: CmBanner,
  react: React,
  events: { onDismiss: 'cm-dismiss' as EventName<CustomEvent> },
});

export const Icon = createComponent({ tagName: 'cm-icon', elementClass: CmIcon, react: React });

export const PageHeader = createComponent({
  tagName: 'cm-page-header',
  elementClass: CmPageHeader,
  react: React,
  events: {
    onPrevious: 'cm-previous' as EventName<CustomEvent>,
    onNext: 'cm-next' as EventName<CustomEvent>,
  },
});

export const ActionBar = createComponent({ tagName: 'cm-action-bar', elementClass: CmActionBar, react: React });

export const SaveBar = createComponent({
  tagName: 'cm-save-bar',
  elementClass: CmSaveBar,
  react: React,
  events: {
    onSave: 'cm-save' as EventName<CustomEvent>,
    onDiscard: 'cm-discard' as EventName<CustomEvent>,
  },
});

export const InfoPanel = createComponent({
  tagName: 'cm-info-panel',
  elementClass: CmInfoPanel,
  react: React,
  events: { onAction: 'cm-action' as EventName<CustomEvent> },
});

export const InfoItem = createComponent({
  tagName: 'cm-info-item',
  elementClass: CmInfoItem,
  react: React,
  events: { onEdit: 'cm-edit' as EventName<CustomEvent> }, // 1.9.1: the pencil of an `editable` item
});

export const Accordion = createComponent({
  tagName: 'cm-accordion',
  elementClass: CmAccordion,
  react: React,
  events: { onToggle: 'cm-toggle' as EventName<CustomEvent<{ open: boolean }>> },
});

/** Fills an empty list or page and offers the next step; `illustration="no-orders"` and the other built-in drawings since 1.28.0. */
export const EmptyState = createComponent({
  tagName: 'cm-empty-state',
  elementClass: CmEmptyState,
  react: React,
  events: { onAction: 'cm-action' as EventName<CustomEvent> },
});

export const Skeleton = createComponent({ tagName: 'cm-skeleton', elementClass: CmSkeleton, react: React });

export const SkeletonDisplay = createComponent({ tagName: 'cm-skeleton-display', elementClass: CmSkeletonDisplay, react: React });

export const Comment = createComponent({ tagName: 'cm-comment', elementClass: CmComment, react: React });

export const CommentBox = createComponent({
  tagName: 'cm-comment-box',
  elementClass: CmCommentBox,
  react: React,
  events: { onSubmit: 'cm-submit' as EventName<CustomEvent<{ value: string }>> },
});

export const Timeline = createComponent({
  tagName: 'cm-timeline',
  elementClass: CmTimeline,
  react: React,
  events: { onLoadMore: 'cm-load-more' as EventName<CustomEvent> },
});

export const TimelineItem = createComponent({ tagName: 'cm-timeline-item', elementClass: CmTimelineItem, react: React });

/** Board: render columns and cards from your data and set `controlled`; move the card in your state in `onMove`. */
export const Board = createComponent({
  tagName: 'cm-board',
  elementClass: CmBoard,
  react: React,
  events: {
    onMove: 'cm-move' as EventName<CustomEvent<BoardMoveDetail>>,
    onLoadMore: 'cm-load-more' as EventName<CustomEvent<{ column: CmBoardColumn; value: string }>>,
  },
});

export const BoardColumn = createComponent({
  tagName: 'cm-board-column',
  elementClass: CmBoardColumn,
  react: React,
  events: { onLoadMore: 'cm-load-more' as EventName<CustomEvent<{ column: CmBoardColumn; value: string }>> },
});

export const BoardCard = createComponent({ tagName: 'cm-board-card', elementClass: CmBoardCard, react: React });

/**
 * Calendar: render `CalendarEvent`s from your data, load them in `onRangeChange`, and set `controlled` to change an
 * event's start and end in your state in `onMove`.
 */
export const Calendar = createComponent({
  tagName: 'cm-calendar',
  elementClass: CmCalendar,
  react: React,
  events: {
    onRangeChange: 'cm-range-change' as EventName<CustomEvent<CalendarRange>>,
    onMove: 'cm-move' as EventName<CustomEvent<CalendarMoveDetail>>,
    onAdd: 'cm-add' as EventName<CustomEvent<CalendarAddDetail>>,
    onOpen: 'cm-open' as EventName<CustomEvent<{ value: string; event: CmCalendarEvent }>>,
  },
});

export const CalendarEvent = createComponent({ tagName: 'cm-calendar-event', elementClass: CmCalendarEvent, react: React });

export const SmartTip = createComponent({ tagName: 'cm-smart-tip', elementClass: CmSmartTip, react: React });

export const SmartTips = createComponent({
  tagName: 'cm-smart-tips',
  elementClass: CmSmartTips,
  react: React,
  events: { onTour: 'cm-tour' as EventName<CustomEvent> },
});

/** A checklist card that walks a merchant through setting something up, with a progress ring (since 1.27.0). */
export const SetupGuide = createComponent({
  tagName: 'cm-setup-guide', elementClass: CmSetupGuide, react: React,
  events: {
    onToggle: 'cm-toggle' as EventName<CustomEvent<{ open: boolean }>>,
    onDismiss: 'cm-dismiss' as EventName<CustomEvent>,
    onComplete: 'cm-complete' as EventName<CustomEvent>,
  },
});

/** One task in a SetupGuide (since 1.27.0). */
export const SetupStep = createComponent({
  tagName: 'cm-setup-step', elementClass: CmSetupStep, react: React,
  events: { onStepToggle: 'cm-step-toggle' as EventName<CustomEvent<{ complete: boolean }>> },
});

/** Where the merchant is in a flow of a few steps (since 1.27.0). */
export const Stepper = createComponent({
  tagName: 'cm-stepper', elementClass: CmStepper, react: React,
  events: { onStepSelect: 'cm-step-select' as EventName<CustomEvent<{ index: number }>> },
});

/** A conversation with customers, staff or an assistant, newest at the end (experimental). */
export const MessageThread = createComponent({ tagName: 'cm-message-thread', elementClass: CmMessageThread, react: React });

/** One message in a MessageThread, `<cm-message>` (experimental). Named ThreadMessage: `Message` is the strings type. */
export const ThreadMessage = createComponent({
  tagName: 'cm-message', elementClass: CmMessage, react: React,
  events: { onRetry: 'cm-retry' as EventName<CustomEvent> },
});

/** Writes a message, with files, in a conversation or to an assistant (experimental). */
export const MessageComposer = createComponent({
  tagName: 'cm-message-composer', elementClass: CmMessageComposer, react: React,
  events: {
    onSend: 'cm-send' as EventName<CustomEvent<{ value: string; files: File[] }>>,
    onStop: 'cm-stop' as EventName<CustomEvent>,
    onReject: 'cm-reject' as EventName<CustomEvent<{ files: File[] }>>,
  },
});

/** One action an assistant took, as a collapsed line in a MessageThread, `<cm-message-activity>` (experimental). */
export const MessageActivity = createComponent({ tagName: 'cm-message-activity', elementClass: CmMessageActivity, react: React });

/** Asks the merchant to allow or deny an action an assistant wants to take, `<cm-confirmation>` (experimental). */
export const Confirmation = createComponent({
  tagName: 'cm-confirmation', elementClass: CmConfirmation, react: React,
  events: { onAllow: 'cm-allow' as EventName<CustomEvent>, onDeny: 'cm-deny' as EventName<CustomEvent> },
});

export const Pagination = createComponent({
  tagName: 'cm-pagination',
  elementClass: CmPagination,
  react: React,
  events: {
    onPageChange: 'cm-page-change' as EventName<CustomEvent<{ page: number }>>,
    onPageSizeChange: 'cm-page-size-change' as EventName<CustomEvent<{ pageSize: number }>>,
  },
});

export const StatusTabs = createComponent({
  tagName: 'cm-status-tabs',
  elementClass: CmStatusTabs,
  react: React,
  events: { onChange: 'change' as EventName<Event> },
});

export const TableHeader = createComponent({
  tagName: 'cm-table-header',
  elementClass: CmTableHeader,
  react: React,
  events: {
    onSort: 'cm-sort' as EventName<CustomEvent<{ key: string; direction: 'ascending' | 'descending' }>>,
    onSelectAll: 'cm-select-all' as EventName<CustomEvent<{ checked: boolean }>>,
  },
});

export const DataTable = createComponent({
  tagName: 'cm-data-table',
  elementClass: CmDataTable,
  react: React,
  events: {
    onSort: 'cm-sort' as EventName<CustomEvent<{ key: string; direction: 'ascending' | 'descending' }>>,
    /** Since 1.6: a button in an `actions` column was pressed. */
    onRowAction: 'cm-row-action' as EventName<CustomEvent<{ action: string; row: DataTableRow; index: number }>>,
    /** Since 1.6: the merchant resized a column (`resizable`). */
    onColumnResize: 'cm-column-resize' as EventName<CustomEvent<{ key: string; width: number }>>,
    /** Since 1.6: the merchant showed or hid a column with the column picker. */
    onColumnsChange: 'cm-columns-change' as EventName<CustomEvent<{ key: string; visible: boolean; columns: DataTableColumn[] }>>,
  },
});

export const ResourceList = createComponent({
  tagName: 'cm-resource-list',
  elementClass: CmResourceList,
  react: React,
  events: { onSelectionChange: 'cm-selection-change' as EventName<CustomEvent<{ selected: string[]; all: boolean }>> },
});

export const ResourceItem = createComponent({
  tagName: 'cm-resource-item',
  elementClass: CmResourceItem,
  react: React,
  events: { onResourceSelect: 'cm-resource-select' as EventName<CustomEvent<{ value: string; selected: boolean }>> },
});

type ReorderDetail = { item: HTMLElement; from: number; to: number };
/** `cm-move` (since 1.3): a row moved into another `cm-nested-list` with the same `group`. */
type MoveDetail = { item: HTMLElement; from: number; to: number; fromList: HTMLElement; toList: HTMLElement };

export const NestedList = createComponent({
  tagName: 'cm-nested-list',
  elementClass: CmNestedList,
  react: React,
  events: {
    onReorder: 'cm-reorder' as EventName<CustomEvent<ReorderDetail>>,
    onMove: 'cm-move' as EventName<CustomEvent<MoveDetail>>,
    onToggle: 'cm-toggle' as EventName<CustomEvent<{ open: boolean }>>,
  },
});

export const NestedItem = createComponent({
  tagName: 'cm-nested-item',
  elementClass: CmNestedItem,
  react: React,
  events: {
    onReorder: 'cm-reorder' as EventName<CustomEvent<ReorderDetail>>,
    onMove: 'cm-move' as EventName<CustomEvent<MoveDetail>>,
  },
});

export const ReportTile = createComponent({ tagName: 'cm-report-tile', elementClass: CmReportTile, react: React });

export const ReportTiles = createComponent({ tagName: 'cm-report-tiles', elementClass: CmReportTiles, react: React });

export const Metric = createComponent({ tagName: 'cm-metric', elementClass: CmMetric, react: React });

type NavigateDetail = { item: NavItem; value: string; href: string };

export const NavItemElement = createComponent({ tagName: 'cm-nav-item', elementClass: CmNavItem, react: React });

export const SideNavigation = createComponent({
  tagName: 'cm-side-navigation',
  elementClass: CmSideNavigation,
  react: React,
  events: {
    onNavigate: 'cm-navigate' as EventName<CustomEvent<NavigateDetail>>,
    onExpand: 'cm-expand' as EventName<CustomEvent<{ item: NavItem; expanded: boolean }>>,
    onCollapse: 'cm-collapse' as EventName<CustomEvent<{ collapsed: boolean }>>,
  },
});

export const HeaderBar = createComponent({
  tagName: 'cm-header-bar',
  elementClass: CmHeaderBar,
  react: React,
  events: {
    onStoreSwitch: 'cm-store-switch' as EventName<CustomEvent>,
    onWallet: 'cm-wallet' as EventName<CustomEvent>,
    onAccount: 'cm-account' as EventName<CustomEvent>,
    onSearchToggle: 'cm-search-toggle' as EventName<CustomEvent<{ open: boolean }>>,
  },
});

export const BottomNavigation = createComponent({
  tagName: 'cm-bottom-navigation',
  elementClass: CmBottomNavigation,
  react: React,
  events: { onNavigate: 'cm-navigate' as EventName<CustomEvent<NavigateDetail>> },
});

export const MobileMenu = createComponent({
  tagName: 'cm-mobile-menu',
  elementClass: CmMobileMenu,
  react: React,
  events: {
    onNavigate: 'cm-navigate' as EventName<CustomEvent<NavigateDetail>>,
    onStoreSwitch: 'cm-store-switch' as EventName<CustomEvent>,
    onAccount: 'cm-account' as EventName<CustomEvent>,
    onMenuCurrent: 'cm-menu-current' as EventName<CustomEvent<{ current: boolean }>>,
  },
});

export const FlashOfferBar = createComponent({
  tagName: 'cm-flash-offer-bar',
  elementClass: CmFlashOfferBar,
  react: React,
  events: { onDismiss: 'cm-dismiss' as EventName<CustomEvent> },
});

export const LinkTabs = createComponent({
  tagName: 'cm-link-tabs',
  elementClass: CmLinkTabs,
  react: React,
  events: { onNavigate: 'cm-navigate' as EventName<CustomEvent<NavigateDetail>> },
});

export const AppCard = createComponent({ tagName: 'cm-app-card', elementClass: CmAppCard, react: React });

/** Overlay events: `onClose` is cancelable (`event.preventDefault()` keeps it open). */
const overlayEvents = {
  onOpen: 'cm-open' as EventName<CustomEvent>,
  onClose: 'cm-close' as EventName<CustomEvent<{ reason: CloseReason }>>,
  onClosed: 'cm-closed' as EventName<CustomEvent>,
};

export const Modal = createComponent({ tagName: 'cm-modal', elementClass: CmModal, react: React, events: overlayEvents });

export const SidePanel = createComponent({ tagName: 'cm-side-panel', elementClass: CmSidePanel, react: React, events: overlayEvents });

export const FilterPanel = createComponent({
  tagName: 'cm-filter-panel',
  elementClass: CmFilterPanel,
  react: React,
  events: {
    ...overlayEvents,
    onFilterApply: 'cm-filter-apply' as EventName<CustomEvent<{ values: FilterValues; query: string }>>,
    onFilterReset: 'cm-filter-reset' as EventName<CustomEvent>,
  },
});

export const MenuItemElement = createComponent({ tagName: 'cm-menu-item', elementClass: CmMenuItem, react: React });

export const ActionMenu = createComponent({
  tagName: 'cm-action-menu',
  elementClass: CmActionMenu,
  react: React,
  events: {
    onSelect: 'cm-select' as EventName<CustomEvent<{ value: string; item: MenuItem }>>,
    onToggle: 'cm-toggle' as EventName<CustomEvent<{ open: boolean }>>,
  },
});

/** The signed-in person's menu for the header bar's `account` slot (since 1.9.2). */
export const AccountMenu = createComponent({
  tagName: 'cm-account-menu',
  elementClass: CmAccountMenu,
  react: React,
  events: {
    onSelect: 'cm-select' as EventName<CustomEvent<{ value: string; item: MenuItem }>>,
    onToggle: 'cm-toggle' as EventName<CustomEvent<{ open: boolean }>>,
  },
});

export const BottomSheet = createComponent({
  tagName: 'cm-bottom-sheet',
  elementClass: CmBottomSheet,
  react: React,
  events: { ...overlayEvents, onSelect: 'cm-select' as EventName<CustomEvent<{ value: string; item: MenuItem }>> },
});

export const NotificationItemElement = createComponent({ tagName: 'cm-notification-item', elementClass: CmNotificationItem, react: React });

export const NotificationPanel = createComponent({
  tagName: 'cm-notification-panel',
  elementClass: CmNotificationPanel,
  react: React,
  events: {
    ...overlayEvents,
    onSelect: 'cm-select' as EventName<CustomEvent<{ value: string; item: NotificationItem }>>,
    onMarkAllRead: 'cm-mark-all-read' as EventName<CustomEvent>,
  },
});

export const Tooltip = createComponent({
  tagName: 'cm-tooltip',
  elementClass: CmTooltip,
  react: React,
  events: { onShow: 'cm-show' as EventName<CustomEvent>, onHide: 'cm-hide' as EventName<CustomEvent> },
});

export const Avatar = createComponent({ tagName: 'cm-avatar', elementClass: CmAvatar, react: React });

export const Thumbnail = createComponent({ tagName: 'cm-thumbnail', elementClass: CmThumbnail, react: React });

export const Toast = createComponent({
  tagName: 'cm-toast',
  elementClass: CmToast,
  react: React,
  events: {
    onAction: 'cm-action' as EventName<CustomEvent<void>>,
    onDismiss: 'cm-dismiss' as EventName<CustomEvent<{ reason: ToastDismissReason }>>,
  },
});

export const ToastRegion = createComponent({ tagName: 'cm-toast-region', elementClass: CmToastRegion, react: React });

export const Spinner = createComponent({ tagName: 'cm-spinner', elementClass: CmSpinner, react: React });
export const Agent = createComponent({ tagName: 'cm-agent', elementClass: CmAgent, react: React });

export const ProgressBar = createComponent({ tagName: 'cm-progress-bar', elementClass: CmProgressBar, react: React });

/** A word-sized chart of one series over time (since 1.10.0). */
export const Sparkline = createComponent({ tagName: 'cm-sparkline', elementClass: CmSparkline, react: React });

/** A line, area or bar chart of one or more series, with legend, tooltip and table view (since 1.27.0). */
export const Chart = createComponent({
  tagName: 'cm-chart', elementClass: CmChart, react: React,
  events: { onSeriesToggle: 'cm-series-toggle' as EventName<CustomEvent<{ name: string; index: number; hidden: boolean }>> },
});

/** Parts of one whole as a ring, with the total in the middle and a list of shares (since 1.27.0). */
export const DonutChart = createComponent({ tagName: 'cm-donut-chart', elementClass: CmDonutChart, react: React });

/** A ranked list with a bar behind each name, scaled to the largest value (since 1.27.0). */
export const BarList = createComponent({ tagName: 'cm-bar-list', elementClass: CmBarList, react: React });

/** An amount of money: lakh and crore, Dr / Cr, a spoken minus, a foreign amount with its rupee value (since 1.32). */
export const Amount = createComponent({ tagName: 'cm-amount', elementClass: CmAmount, react: React });

/** A dashboard headline for one kind of money, with its colour, icon, change and hint (since 1.32). */
export const MoneyTile = createComponent({ tagName: 'cm-money-tile', elementClass: CmMoneyTile, react: React });

/** Receivables or payables by age, in shades of the kind's colour (since 1.32). */
export const AgingBar = createComponent({ tagName: 'cm-aging-bar', elementClass: CmAgingBar, react: React });

/** An account register or party statement with opening and closing rows, month breaks and a running balance (since 1.32). */
export const Ledger = createComponent({
  tagName: 'cm-ledger', elementClass: CmLedger, react: React,
  events: { onRowAction: 'cm-row-action' as EventName<CustomEvent<{ action: 'match'; row: LedgerRow; id: LedgerRow['id']; index: number }>> },
});

/** Invoice or bill lines edited in place, a form control that submits them as JSON (since 1.32). `onChange` is `cm-change`: `detail` is `{ lines, totals }`. */
export const LineItems = createComponent({
  tagName: 'cm-line-items', elementClass: CmLineItems, react: React,
  events: { onChange: 'cm-change' as EventName<CustomEvent<LineItemsChangeDetail>> },
});

/** Invoice totals: sub total, GST as CGST + SGST or IGST per rate, round off, TDS and what you will receive (since 1.32). */
export const Totals = createComponent({ tagName: 'cm-totals', elementClass: CmTotals, react: React });

/** A split view for invoices and bills: list, toolbar, the document (paper with a status ribbon) and an aside (since 1.32). */
export const DocumentView = createComponent({
  tagName: 'cm-document-view', elementClass: CmDocumentView, react: React,
  events: { onViewChange: 'cm-view-change' as EventName<CustomEvent<{ view: 'document' | 'list' }>> },
});

/** Bank reconciliation: lines to match, suggested matches with how sure each is, Match and Split (since 1.32). */
export const MatchPanel = createComponent({
  tagName: 'cm-match-panel', elementClass: CmMatchPanel, react: React,
  events: {
    onLineSelect: 'cm-line-select' as EventName<CustomEvent<{ id: string }>>,
    onMatch: 'cm-match' as EventName<CustomEvent<{ line: string; candidate: string }>>,
    onSplit: 'cm-split' as EventName<CustomEvent<{ line: string; candidate: string }>>,
  },
});

/** A financial statement: indented lines, collapsible groups, subtotals, a double-ruled total and a change column (since 1.32). */
export const ReportTable = createComponent({
  tagName: 'cm-report-table', elementClass: CmReportTable, react: React,
  events: { onToggle: 'cm-toggle' as EventName<CustomEvent<{ open: boolean; row: ReportRow; index: number }>> },
});
