import type { LucideIcon, LucideProps } from 'lucide-react';
import {
  Activity, Archive, ArrowDown, ArrowUp, Captions, ChartBar, CirclePlay, FileDown, FileImage, Flag, HelpCircle, LayoutGrid, Lightbulb, Link2, Link2Off, LogIn, Maximize2, Megaphone, Minus, Moon, Pencil, ScanText, Send, Shuffle, Square, Sun, Video, VideoOff, Wifi,
  AlarmClock, AlignLeft, ArrowLeftRight, ArrowRight, ArrowRightLeft, AtSign, AudioLines, Award, Baby, BadgeCheck, BadgePercent,
  Banknote, Barcode, Bell, Binary, Blend, BookOpenText, Bot, Braces, Brain, Briefcase, BriefcaseBusiness, Building2, Cake, Calculator,
  CalendarCheck, CalendarClock, CalendarDays, CalendarRange, CaseSensitive, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp,
  CircleCheck, CircleDot, CircleHelp, CircleUserRound, CircleX, Clapperboard, ClipboardCheck, Clock, Code2, CodeXml, Combine, CookingPot,
  Copy, Crop, DatabaseZap, Dices, Download, Droplets, Earth, Eraser, ExternalLink, Eye, EyeOff, FileAudio, FileCheck2, FileCode, FileCode2,
  FileJson, FileOutput, FilePenLine, FileSearch, FileSpreadsheet, FileText, FileType, FileX2, Film, Filter, Fingerprint, FolderArchive,
  FolderOpen, Fuel, Gauge, Gift, GitCompareArrows, Globe, GraduationCap, HandCoins, HardDrive, Hash, Heart, HeartPulse, History, Home,
  Hourglass, Image, ImageDown, ImagePlay, ImagePlus, ImageUp, Images, Info, KeyRound, KeySquare, Landmark, Languages, Laugh, Layers,
  LayoutDashboard, LayoutTemplate, Link, ListChecks, ListPlus, ListTodo, ListX, Loader2, Lock, LockKeyhole, LockOpen, LogOut, Luggage, Mail,
  Menu, MessageSquareText, Mic, Minimize2, MonitorPlay, Music, NotebookPen, Paintbrush, Palette, Pause, PenLine, Percent, PiggyBank, Pilcrow,
  Pipette, Plane, Play, Plus, Presentation, QrCode, Quote, Receipt, ReceiptText, RefreshCw, Regex, Repeat2, RotateCcw, RotateCw, Ruler,
  RulerDimensionLine, Scale, Scaling, ScanLine, Search, Settings, Share2, Shield, ShieldCheck, ShoppingBag, Slice, SlidersHorizontal,
  Smartphone, Sparkle, Sparkles, SpellCheck, Stamp, Star, SwatchBook, Table2, TableProperties, TextCursorInput, Timer, Trash2, TrendingUp, Type,
  UnfoldVertical, Upload, UserRoundPen, Users, UsersRound, Volume2, Wallet, WalletCards, Wand2, Wrench, X, Zap,
} from 'lucide-react';

/** Explicit icon map keeps the bundle small (no namespace import of all Lucide icons). */
export const ICONS: Record<string, LucideIcon> = {
  Activity, Archive, ArrowDown, ArrowUp, Captions, ChartBar, CirclePlay, FileDown, FileImage, Flag, HelpCircle, LayoutGrid, Lightbulb, Link2, Link2Off, LogIn, Maximize2, Megaphone, Minus, Moon, Pencil, ScanText, Send, Shuffle, Square, Sun, Video, VideoOff, Wifi,
  AlarmClock, AlignLeft, ArrowLeftRight, ArrowRight, ArrowRightLeft, AtSign, AudioLines, Award, Baby, BadgeCheck, BadgePercent,
  Banknote, Barcode, Bell, Binary, Blend, BookOpenText, Bot, Braces, Brain, Briefcase, BriefcaseBusiness, Building2, Cake, Calculator,
  CalendarCheck, CalendarClock, CalendarDays, CalendarRange, CaseSensitive, ChartIncreasing: TrendingUp, Check, ChevronDown, ChevronLeft,
  ChevronRight, ChevronUp, CircleCheck, CircleDot, CircleHelp, CircleUserRound, CircleX, Clapperboard, ClipboardCheck, Clock, Code2, CodeXml, Combine,
  CookingPot, Copy, Crop, DatabaseZap, Dices, Download, Droplets, Earth, Eraser, ExternalLink, Eye, EyeOff, FileAudio, FileCheck2, FileCode,
  FileCode2, FileJson, FileOutput, FilePenLine, FileSearch, FileSpreadsheet, FileText, FileType, FileX2, Film, Filter, Fingerprint,
  FolderArchive, FolderOpen, Fuel, Gauge, Gift, GitCompareArrows, Globe, GraduationCap, HandCoins, HardDrive, Hash, Heart, HeartPulse,
  History, Home, Hourglass, Image, ImageDown, ImagePlay, ImagePlus, ImageUp, Images, Info, KeyRound, KeySquare, Landmark, Languages, Laugh,
  Layers, LayoutDashboard, LayoutTemplate, Link, ListChecks, ListPlus, ListTodo, ListX, Loader2, Lock, LockKeyhole, LockOpen, LogOut, Luggage,
  Mail, Menu, MessageSquareText, Mic, Minimize2, MonitorPlay, Music, NotebookPen, Paintbrush, Palette, Pause, PenLine, Percent, PiggyBank,
  Pilcrow, Pipette, Plane, Play, Plus, Presentation, QrCode, Quote, Receipt, ReceiptText, RefreshCw, Regex, Repeat2, RotateCcw, RotateCw,
  Ruler, RulerDimensionLine, Scale, Scaling, ScanLine, Search, Settings, Share2, Shield, ShieldCheck, ShoppingBag, Slice, SlidersHorizontal,
  Smartphone, Sparkle, Sparkles, SpellCheck, Stamp, Star, SwatchBook, Table2, TableProperties, TextCursorInput, Timer, Trash2, TrendingUp, Type,
  UnfoldVertical, Upload, UserRoundPen, Users, UsersRound, Volume2, Wallet, WalletCards, Wand2, Wrench, X, Zap,
};

export type IconName = keyof typeof ICONS;

export function Icon({ name, ...props }: { name?: string | null } & LucideProps) {
  const Cmp = (name && ICONS[name]) || Wrench;
  return <Cmp aria-hidden="true" {...props} />;
}
