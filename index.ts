// ── TekiVex UI — Root Barrel Export ─────────────────────────────────────────
// Component framework targeting WCAG 2.1 AA, with WAI-ARIA patterns throughout.
// AAA is an aspiration, not a blanket guarantee. The internal APG audit and its
// status (all 35 findings fixed) are in docs/A11Y-AUDIT.md#status.

import './src/styles/global.css';

// Theme System
export { ThemeProvider, ThemeContext, useTheme, toCSSVarTheme, usePrefersColorScheme, createTheme, themeFromCSSVars, readThemeFromDOM, isHexColor, isCSSVarReference, THEME_TOKEN_KEYS, quantumDark, auroraLight, highContrastLight, highContrastDark, generatePalette, typography, spacing, breakpoints, shadows, zIndex, radii } from './src/themes';
export type { ThemeTokens, ResolvedTheme, ThemeProviderProps, ColorPalette, ColorScheme, CSSVarMapping, ThemeFromCSSVarsOptions } from './src/themes';

// Components
export { TkxButton } from './src/components/TkxButton';
export type { TkxButtonProps, ButtonVariant, ButtonSize, ButtonColorScheme } from './src/components/TkxButton';

export { TkxCard, TkxCardHeader, TkxCardBody, TkxCardFooter } from './src/components/TkxCard';
export type { TkxCardProps, TkxCardHeaderProps, CardVariant, CardPadding } from './src/components/TkxCard';

export { TkxInput } from './src/components/TkxInput';
export type { TkxInputProps } from './src/components/TkxInput';
export { TkxTextarea } from './src/components/TkxTextarea';
export type { TkxTextareaProps } from './src/components/TkxTextarea';
export { TkxSplitter, TkxSplitterPane } from './src/components/TkxSplitter';
export type { TkxSplitterProps, TkxSplitterPaneProps } from './src/components/TkxSplitter';
export { TkxDescriptions } from './src/components/TkxDescriptions';
export type {
  TkxDescriptionsProps,
  TkxDescriptionsItem,
  TkxDescriptionsColumnMap,
} from './src/components/TkxDescriptions';
export { TkxField } from './src/components/TkxField';
export type { TkxFieldProps, TkxFieldChildProps } from './src/components/TkxField';
export { TkxComboBox } from './src/components/TkxComboBox';
export type { TkxComboBoxProps, ComboBoxOption } from './src/components/TkxComboBox';
export { TkxCode } from './src/components/TkxCode';
export type { TkxCodeProps, TkxCodeLanguage } from './src/components/TkxCode';

export { TkxBadge } from './src/components/TkxBadge';
export type { TkxBadgeProps, BadgeVariant, BadgeSize } from './src/components/TkxBadge';

export { TkxProgress } from './src/components/TkxProgress';
export type { TkxProgressProps, ProgressVariant, ProgressSize } from './src/components/TkxProgress';

export { TkxToggle } from './src/components/TkxToggle';
export type { TkxToggleProps, ToggleSize } from './src/components/TkxToggle';

export { TkxAlert } from './src/components/TkxAlert';
export type { TkxAlertProps, AlertVariant } from './src/components/TkxAlert';

export { TkxModal } from './src/components/TkxModal';
export type { TkxModalProps, ModalSize } from './src/components/TkxModal';

export {
  TkxTabs,
  TkxTabList,
  TkxTab,
  TkxTabPanels,
  TkxTabPanel,
} from './src/components/TkxTabs';
export type { TkxTabsProps, TkxTabListProps, TkxTabProps, TkxTabPanelProps } from './src/components/TkxTabs';

export { TkxTooltip } from './src/components/TkxTooltip';
export type { TkxTooltipProps, TooltipPlacement } from './src/components/TkxTooltip';

export { TkxSkeleton } from './src/components/TkxSkeleton';
export type { TkxSkeletonProps, SkeletonVariant, SkeletonAnimation } from './src/components/TkxSkeleton';

export { TkxAvatar } from './src/components/TkxAvatar';
export type { TkxAvatarProps, AvatarSize, AvatarShape, AvatarStatus } from './src/components/TkxAvatar';

export { TkxTable } from './src/components/TkxTable';
export type { TkxTableProps, ColumnDef, SortDirection } from './src/components/TkxTable';

export { TkxDivider } from './src/components/TkxDivider';
export type { TkxDividerProps } from './src/components/TkxDivider';

// New Components
export { TkxSelect } from './src/components/TkxSelect';
export type { TkxSelectProps, SelectOption, SelectSize } from './src/components/TkxSelect';

export { TkxCheckbox } from './src/components/TkxCheckbox';
export type { TkxCheckboxProps, CheckboxSize } from './src/components/TkxCheckbox';

export { TkxRadio, TkxRadioGroup } from './src/components/TkxRadio';
export type { TkxRadioProps, TkxRadioGroupProps } from './src/components/TkxRadio';

export { TkxToastProvider, useToast, toast } from './src/components/TkxToast';
export type { TkxToastProps, ToastItem, ToastVariant, ToastPosition, ToastStore } from './src/components/TkxToast';

export { TkxAccordion } from './src/components/TkxAccordion';
export type { TkxAccordionProps, AccordionItem } from './src/components/TkxAccordion';

export { TkxDrawer } from './src/components/TkxDrawer';
export type { TkxDrawerProps, DrawerPlacement, DrawerSize } from './src/components/TkxDrawer';

export { TkxDatePicker } from './src/components/TkxDatePicker';
export type { TkxDatePickerProps, DatePickerMode } from './src/components/TkxDatePicker';

export { TkxSlider } from './src/components/TkxSlider';
export type { TkxSliderProps } from './src/components/TkxSlider';

export { TkxPagination } from './src/components/TkxPagination';
export type { TkxPaginationProps } from './src/components/TkxPagination';

export { TkxImage } from './src/components/TkxImage';
export type { TkxImageProps, ImageFit, ImageRatio } from './src/components/TkxImage';

export { TkxFileUpload } from './src/components/TkxFileUpload';
export type { TkxFileUploadProps } from './src/components/TkxFileUpload';

export { TkxRating } from './src/components/TkxRating';
export type { TkxRatingProps, RatingSize } from './src/components/TkxRating';

export { TkxChat, TkxChatBubble, TkxThinkingIndicator } from './src/components/TkxChat';
export type { TkxChatProps, TkxChatBubbleProps, ChatMessage, MessageRole } from './src/components/TkxChat';

// ── Peer-to-peer chat (stable in v3.19; was TkxMessageThread preview in v3.18.x) ──
export { TkxMessageThread as TkxPeerChat } from './src/components/TkxMessageThread';
export type {
  TkxMessageThreadProps as TkxPeerChatProps,
  PeerSender,
  PeerMessage,
  PeerAttachment,
  PeerReaction,
  PeerPresence,
  MessageDeliveryState,
  AttachmentKind,
} from './src/components/TkxMessageThread';

/**
 * @deprecated Renamed to `TkxPeerChat` in v3.19. The original
 * `TkxMessageThread` name shipped as a preview in v3.18.x and is
 * preserved here as a re-export for backward compatibility. Will be
 * removed in v3.20. Update consumer imports at your leisure.
 */
export { TkxMessageThread } from './src/components/TkxMessageThread';
/** @deprecated Use `TkxPeerChatProps` from v3.19. */
export type { TkxMessageThreadProps } from './src/components/TkxMessageThread';

export { TkxTag, TkxTagInput } from './src/components/TkxTag';
export type { TkxTagProps, TkxTagInputProps, TagVariant, TagSize, TagColorScheme } from './src/components/TkxTag';

export { TkxTimeline } from './src/components/TkxTimeline';
export type { TkxTimelineProps, TimelineItem, TimelineVariant, TimelineItemStatus } from './src/components/TkxTimeline';

export { TkxMenu } from './src/components/TkxMenu';
export type { TkxMenuProps } from './src/components/TkxMenu';

export { TkxClock } from './src/components/TkxClock';
export type { TkxClockProps } from './src/components/TkxClock';

export { TkxVideoPlayer, DEFAULT_VIDEO_LABELS } from './src/components/TkxVideoPlayer';
export {
  TkxAudioPlayer,
  DEFAULT_AUDIO_LABELS,
  DEFAULT_EQ_BANDS,
  DEFAULT_EQ_PRESETS,
  computePeaks,
  decodeAudioPeaks,
  resamplePeaks,
} from './src/components/TkxAudioPlayer';
export type {
  TkxAudioPlayerProps,
  TkxAudioPlayerHandle,
  AudioTrack,
  AudioChapter,
  AudioRepeatMode,
  AudioSleepTimer,
  AudioSlot,
  AudioPlayerLabels,
} from './src/components/TkxAudioPlayer';
export { TkxMediaRecorder, DEFAULT_RECORDER_LABELS } from './src/components/TkxMediaRecorder';
export type {
  TkxMediaRecorderProps,
  TkxMediaRecorderHandle,
  MediaRecorderLabels,
  RecorderSource,
  RecorderStatus,
  RecorderError,
  RecorderErrorCode,
  Recording,
  RecorderDevice,
  MediaRecorderControls,
} from './src/components/TkxMediaRecorder';
export type {
  TkxVideoPlayerProps,
  TkxVideoPlayerHandle,
  VideoChapter,
  VideoSubtitle,
  VideoThumbnails,
  VideoThumbnailSprite,
  VideoPlaylistItem,
  VideoCaptionStyle,
  VideoSlot,
  VideoPlayerLabels,
} from './src/components/TkxVideoPlayer';

export { TkxStepper } from './src/components/TkxStepper';
export type { TkxStepperProps } from './src/components/TkxStepper';

export { TkxColorPicker } from './src/components/TkxColorPicker';
export type { TkxColorPickerProps, ColorFormat } from './src/components/TkxColorPicker';

export { TkxNumberInput } from './src/components/TkxNumberInput';
export type { TkxNumberInputProps } from './src/components/TkxNumberInput';

export { TkxOTP } from './src/components/TkxOTP';
export type { TkxOTPProps } from './src/components/TkxOTP';

export { TkxCommand, useTkxCommand } from './src/components/TkxCommand';
export type { TkxCommandProps, CommandItem } from './src/components/TkxCommand';

export { TkxCarousel } from './src/components/TkxCarousel';
export type { TkxCarouselProps } from './src/components/TkxCarousel';

// Enterprise Components (v2.1+)
export * from './src/components/TkxBreadcrumb';
export * from './src/components/TkxPopover';
export * from './src/components/TkxAutocomplete';
export * from './src/components/TkxTreeView';
export * from './src/components/TkxToolbar';
export * from './src/components/TkxTransferList';
export * from './src/components/TkxSpeedDial';
export * from './src/components/TkxAppBar';
export * from './src/components/TkxBottomNav';
export * from './src/components/TkxSnackbar';
export * from './src/components/TkxDataGrid';
export * from './src/components/TkxMasonry';
export * from './src/components/TkxRichTextDisplay';
export * from './src/components/TkxMarkdown';

// Core Components (v2.2+)
export * from './src/components/TkxForm';
export * from './src/components/TkxLayout';
export * from './src/components/TkxConfigProvider';
export * from './src/components/TkxTypography';
export * from './src/components/TkxSpin';
export * from './src/components/TkxEmpty';
export * from './src/components/TkxStatistic';

// Components (v2.3+)
export * from './src/components/TkxSegmented';
export * from './src/components/TkxMentions';
export * from './src/components/TkxQRCode';
export * from './src/components/TkxResult';
export * from './src/components/TkxTour';
export * from './src/components/TkxWatermark';
export * from './src/components/TkxAffix';
export * from './src/components/TkxAnchor';
export * from './src/components/TkxCascader';
export * from './src/components/TkxList';

// Icon + Logo — were missing from the root entry but available via
// src/components/index.ts. Added 2026-06-07 so consumers can do
// `import { TkxIcon, TkxLogo } from 'tekivex-ui'` per the README,
// and so docs-site demo islands at /components/icon/ and /components/logo/
// can render. See commits for IconDemo / LogoDemo restoration.
export * from './src/components/TkxIcon';
export * from './src/components/TkxLogo';

// Security dashboard — live event stream from the security kernel.
// (v3.21 — "make the invisible kernel visible")
export {
  TkxSecurityDashboard,
  SecurityProvider,
  useSecurityEvents,
} from './src/components/TkxSecurityDashboard';
export type {
  TkxSecurityDashboardProps,
  SecurityProviderProps,
  SecurityEventsState,
} from './src/components/TkxSecurityDashboard';
export {
  onSecurityEvent,
  getRecentSecurityEvents,
  clearSecurityEvents,
  emitSecurityEvent,
} from './src/engine/security';
export type {
  SecurityEvent,
  SecurityEventType,
  SecuritySeverity,
} from './src/engine/security';

// Components (v2.7) — Phase 1 quick wins
export * from './src/components/TkxCaptcha';
export * from './src/components/TkxFontProvider';
export * from './src/components/TkxPhoneInput';
export * from './src/components/TkxImageEditor';

// Components (v2.8) — gap-closing batch
export * from './src/components/TkxPaymentButton';
export * from './src/components/TkxSignaturePad';
export * from './src/components/TkxAddressInput';
export * from './src/components/TkxCurrencyInput';
export * from './src/components/TkxSortable';
export * from './src/components/TkxConfetti';
export * from './src/components/TkxSEO';
export * from './src/components/TkxCalendarLunar';
export * from './src/components/TkxCheckout';

// Components (v2.9) — Indian KYC pack + subscription helpers
export * from './src/components/TkxAadhaarInput';
export * from './src/components/TkxKycInputs';
export * from './src/components/TkxSubscription';

export { TkxOrgChart } from './src/components/TkxOrgChart';
export type { TkxOrgChartProps, OrgNode } from './src/components/TkxOrgChart';

// i18n / RTL — locale strings live in 'tekivex-ui/i18n' to keep the main bundle small.
// Provider, hooks and direction utils stay here so most apps can use i18n with one English locale or none.
export { I18nProvider } from './src/i18n/I18nProvider';
export { useI18n, useLocale, useDirection, isRTL, I18nContext } from './src/i18n';
// Note: locale strings (enUS, esES, frFR, ...) and LOCALES are now exported from 'tekivex-ui/i18n'
export type { LocaleStrings, LocaleCode, Direction, I18nContextValue } from './src/i18n';
export type { I18nProviderProps } from './src/i18n/I18nProvider';

// Accessibility Primitives
export { SkipNav, LiveRegion, FocusTrap, VisuallyHidden } from './src/a11y';
export type { SkipNavProps, LiveRegionProps, FocusTrapProps } from './src/a11y';

// Hooks
export {
  useReducedMotion,
  useHighContrast,
  useFocusTrap,
  useAnnounce,
  useEscapeKey,
  useClickOutside,
  useVirtualList,
  useVariableVirtualList,
} from './src/hooks';
export type { VirtualListOptions, VirtualListResult } from './src/hooks';
export type { VariableVirtualListOptions, VariableVirtualListResult } from './src/hooks';

// Engine APIs (public surface)
export { Quantum, fnv1aHash, LRUCache, memoize, batchUpdate } from './src/engine/quantum';
export {
  Shield,
  SecurityCore,
  sanitizeString,
  escapeHTML,
  sanitizeHref,
  SAFE_URL_SCHEMES,
  sanitizeHTML,
  sanitizeCSS,
  sanitizeJSON,
  sanitizeUnicode,
  sanitizeProps,
  validateProps,
  isSafeAttrName,
  buildTkxCSP,
  installTrustedTypes,
  isFramed,
  installFrameBuster,
  createRateLimiter,
  sniffMimeType,
  scrubPII,
  deepFreeze,
  audit,
  getAuditLog,
  verifyAuditIntegrity,
} from './src/engine/security';
export type { TkxCSPOptions, RateLimiter, SanitizeHrefOptions } from './src/engine/security';
export { WCAGEngine, contrastRatio, meetsAA, meetsAAA, getAccessibleForeground, createFocusTrap, prefersReducedMotion, prefersHighContrast } from './src/engine/wcag';
export { TKX, css, fromObject, responsive, keyframes, cssVar, extractCSS, injectStyles } from './src/engine/css';

// TKX Atomic CSS Engine — the utility-first system (better than Tailwind)
export { tkx, tx, cx, extractAtomicCSS, resetAtomicCSS, tkxPlugin, tkxRemovePlugin, tkxListPlugins, resolvePluginUtility } from './src/engine/tkx';
export type { TkxPluginDef } from './src/engine/tkx';
export type { TkxInput as TkxUtilityInput } from './src/engine/tkx';

export { TkxDropdown } from './src/components/TkxDropdown';
export type { TkxDropdownProps, DropdownItem, DropdownGroup } from './src/components/TkxDropdown';

// ── AI-native components ──────────────────────────────────────────────────────
// [experimental] TkxAIConfidenceBar, TkxAIChatBubble, TkxAIThinking, TkxQuantumForm
// — gated until v3.18; not part of public API.
// Opt-in via 'tekivex-ui/experimental'. Source files remain in src/components/ but
// are excluded from the public bundle so the headline component count reflects
// production-grade, test-covered components only.
// export { TkxAIConfidenceBar } from './src/components/TkxAIConfidenceBar';
// export type { TkxAIConfidenceBarProps } from './src/components/TkxAIConfidenceBar';
// export { TkxAIChatBubble } from './src/components/TkxAIChatBubble';
// export type { TkxAIChatBubbleProps, AIRole } from './src/components/TkxAIChatBubble';
// export { TkxAIThinking } from './src/components/TkxAIThinking';
// export type { TkxAIThinkingProps } from './src/components/TkxAIThinking';

// ── Holographic / 3D-tilt family ──────────────────────────────────────────────
export {
  TkxHolographicSurface,
  TkxHolographicCard,
  TkxHolographicAvatar,
  TkxHolographicBadge,
  TkxHolographicButton,
} from './src/components/TkxHolographic';
export type {
  TkxHolographicSurfaceProps,
  TkxHolographicCardProps,
  TkxHolographicAvatarProps,
  TkxHolographicBadgeProps,
  TkxHolographicButtonProps,
} from './src/components/TkxHolographic';
export { injectHolographicStyles } from './src/components/TkxHolographic';

// ── Holographic / extended family (Panel, Gauge, Progress, Terminal) ─────────
export {
  TkxHolographicPanel,
  TkxHolographicGauge,
  TkxHolographicProgress,
  TkxHolographicTerminal,
} from './src/components/TkxHolographicAdvanced';
export type {
  TkxHolographicPanelProps,
  TkxHolographicGaugeProps,
  TkxHolographicProgressProps,
  TkxHolographicTerminalProps,
} from './src/components/TkxHolographicAdvanced';

// ── Project management ────────────────────────────────────────────────────────
export { TkxKanban } from './src/components/TkxKanban';
export type {
  TkxKanbanProps,
  TkxKanbanCard,
  TkxKanbanColumn,
  TkxKanbanReorderEvent,
} from './src/components/TkxKanban';

// ── Rich text editing ─────────────────────────────────────────────────────────
export { TkxRichEditor } from './src/components/TkxRichEditor';
export type { TkxRichEditorProps, TkxRichEditorHandle } from './src/components/TkxRichEditor';

// ── Theme studio ──────────────────────────────────────────────────────────────
export { TkxThemeStudio } from './src/components/TkxThemeStudio';
export type { TkxThemeStudioProps } from './src/components/TkxThemeStudio';

// ── Calendar heatmap ──────────────────────────────────────────────────────────
export { TkxCalendarHeatmap } from './src/components/TkxCalendarHeatmap';
export type {
  TkxCalendarHeatmapProps,
  HeatmapDataPoint,
} from './src/components/TkxCalendarHeatmap';

// ── Accessibility checker ─────────────────────────────────────────────────────
export { TkxAccessibilityChecker } from './src/components/TkxAccessibilityChecker';
export type { TkxAccessibilityCheckerProps } from './src/components/TkxAccessibilityChecker';

// ── Mind map ──────────────────────────────────────────────────────────────────
export { TkxMindMap } from './src/components/TkxMindMap';
export type { TkxMindMapProps, MindMapNode } from './src/components/TkxMindMap';

// ── Flow chart (node-edge graph editor) ──────────────────────────────────────
export { TkxFlowChart, nodeAnchors, edgePath } from './src/components/TkxFlowChart';
export type {
  TkxFlowChartProps,
  FlowChartData,
  FlowNode,
  FlowEdge,
  Viewport as FlowChartViewport,
} from './src/components/TkxFlowChart';

// ── Command palette ──────────────────────────────────────────────────────────
export { TkxCommandPalette, fuzzyScore } from './src/components/TkxCommandPalette';
export type {
  TkxCommandPaletteProps,
  CommandPaletteCommand,
  CommandHotkey,
} from './src/components/TkxCommandPalette';

// ── Chart primitives (v3.21) — zero runtime dependencies ─────────────────────
export { TkxSparkline } from './src/components/TkxSparkline';
export type { TkxSparklineProps, SparklineVariant } from './src/components/TkxSparkline';

export { TkxGauge } from './src/components/TkxGauge';
export type { TkxGaugeProps, GaugeVariant, GaugeThreshold } from './src/components/TkxGauge';

export { TkxHeatmap } from './src/components/TkxHeatmap';
export type { TkxHeatmapProps, TkxHeatmapCell } from './src/components/TkxHeatmap';

export { TkxFunnelChart } from './src/components/TkxFunnelChart';
export type { TkxFunnelChartProps, TkxFunnelStage } from './src/components/TkxFunnelChart';

export { TkxTreemap } from './src/components/TkxTreemap';
export type { TkxTreemapProps, TkxTreemapNode } from './src/components/TkxTreemap';

// ── Gantt chart ───────────────────────────────────────────────────────────────
export { TkxGantt, parseDay, formatDay, dayDiff } from './src/components/TkxGantt';
export type { TkxGanttProps, GanttTask } from './src/components/TkxGantt';

// ── Pivot table ───────────────────────────────────────────────────────────────
export { TkxPivotTable } from './src/components/TkxPivotTable';
export type {
  TkxPivotTableProps,
  PivotValue,
  PivotAggregator,
  PivotRecord,
} from './src/components/TkxPivotTable';

// ── Formula bar (companion to TkxSpreadsheet) ───────────────────────────────
export { TkxFormulaBar } from './src/components/TkxFormulaBar';
export type { TkxFormulaBarProps } from './src/components/TkxFormulaBar';

// ── Spreadsheet ───────────────────────────────────────────────────────────────
export {
  TkxSpreadsheet,
  evaluate as evaluateCell,
  colLetter,
  colIndex,
  addr as cellAddr,
  parseAddr as parseCellAddr,
  spreadsheetToRecords,
  recordsToSpreadsheet,
} from './src/components/TkxSpreadsheet';
export type { TkxSpreadsheetProps, SpreadsheetData } from './src/components/TkxSpreadsheet';

// ── Form builder ──────────────────────────────────────────────────────────────
export { TkxFormBuilder, validateField } from './src/components/TkxFormBuilder';
export type {
  TkxFormBuilderProps,
  FormSchema,
  FormField,
  FormFieldType,
  FormFieldOption,
} from './src/components/TkxFormBuilder';

// ── Schema-to-UI form generator ────────────────────────────────────────────────
// Renders a working, themed, accessible, security-hardened form from a
// FormSchema (the same model TkxFormBuilder produces). String values pass
// through the security kernel before onSubmit — see TkxSecurityDashboard.
export { TkxAutoForm } from './src/components/TkxAutoForm';
export type { TkxAutoFormProps } from './src/components/TkxAutoForm';

// ── Resume + Biodata templates ────────────────────────────────────────────────
// Moved out of tekivex-ui into their own repos so apps that only need the
// templates don't have to pull the entire UI library:
//
//   npm install tekivex-resume-templates    # 12 resume layouts + generator
//   npm install tekivex-biodata-templates   # 12 biodata layouts + generator
//
// Both packages now declare tekivex-ui as a peer-dependency, so they
// compose with the rest of this library when an app needs both.
//
//   https://github.com/007krcs/tekivex-resume-templates
//   https://github.com/007krcs/tekivex-biodata-templates

// Note: heavy feature bundles are exposed via subpath exports to keep the root bundle small.
//   Quantum AI components & engine  → 'tekivex-ui/quantum'
//     (TkxQuantumForm, TkxThemeBuilder, TkxPlayground, QuantumAI, Qubit, QuantumAnnealer, ...)
//   Real-Time UI components         → 'tekivex-ui/realtime'
//     (TkxLiveFeed, TkxLiveMetrics, TkxRealTimeChart, TkxLiveLog)
//   27-locale i18n strings          → 'tekivex-ui/i18n'
//   Charts (recharts wrapper)       → 'tekivex-ui/charts'
//   Headless hooks                  → 'tekivex-ui/headless'
