<script setup lang="ts">
import {
  Bell,
  Calendar,
  CalendarClock,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleAlert,
  CircleCheck,
  CircleDot,
  Clock,
  Copy,
  Download,
  Ellipsis,
  ExternalLink,
  Eye,
  FileText,
  Flag,
  History,
  House,
  Inbox,
  Info,
  LayoutDashboard,
  ListFilter,
  LoaderCircle,
  Lock,
  LogOut,
  Mail,
  Moon,
  Package,
  Paperclip,
  Pencil,
  Plus,
  ReceiptText,
  RefreshCw,
  ScanText,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  TriangleAlert,
  Undo2,
  Upload,
  UserRound,
  Users,
  X,
} from '@lucide/vue'
import { computed, type Component } from 'vue'

// Names follow the Figma icon set (icon/<lucide-name>); stroke 1.5 at 24 px, scaled with the icon.
const icons = {
  bell: Bell,
  calendar: Calendar,
  'calendar-clock': CalendarClock,
  camera: Camera,
  check: Check,
  'chevron-down': ChevronDown,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  'chevron-up': ChevronUp,
  'circle-alert': CircleAlert,
  'circle-check': CircleCheck,
  'circle-dot': CircleDot,
  clock: Clock,
  copy: Copy,
  download: Download,
  ellipsis: Ellipsis,
  'external-link': ExternalLink,
  eye: Eye,
  'file-text': FileText,
  flag: Flag,
  history: History,
  house: House,
  inbox: Inbox,
  info: Info,
  'layout-dashboard': LayoutDashboard,
  'list-filter': ListFilter,
  'loader-circle': LoaderCircle,
  lock: Lock,
  'log-out': LogOut,
  mail: Mail,
  moon: Moon,
  package: Package,
  paperclip: Paperclip,
  pencil: Pencil,
  plus: Plus,
  'receipt-text': ReceiptText,
  'refresh-cw': RefreshCw,
  'scan-text': ScanText,
  search: Search,
  settings: Settings,
  shield: Shield,
  'shield-check': ShieldCheck,
  'sliders-horizontal': SlidersHorizontal,
  sun: Sun,
  'trash-2': Trash2,
  'triangle-alert': TriangleAlert,
  'undo-2': Undo2,
  upload: Upload,
  'user-round': UserRound,
  users: Users,
  x: X,
} satisfies Record<string, Component>

export type IconName = keyof typeof icons

const props = withDefaults(defineProps<{ name: IconName; size?: 16 | 20 | 24 }>(), { size: 20 })

const icon = computed(() => icons[props.name])
</script>

<template>
  <component
    :is="icon"
    class="app-icon"
    :size="size"
    :stroke-width="1.5"
    aria-hidden="true"
    focusable="false"
  />
</template>
