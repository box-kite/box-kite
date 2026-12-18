import {
  AlignLeft,
  Anchor,
  BellRing,
  Blend,
  Blocks,
  BookOpen,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  Bot,
  Box as BoxIcon,
  ChartSpline,
  CheckSquare,
  ChevronDown,
  Circle,
  CirclePlay,
  Columns3,
  DoorOpen,
  Download,
  Gauge,
  Highlighter,
  Languages,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  LayoutList,
  List as ListIcon,
  ListCollapse,
  LoaderCircle,
  MessageSquare,
  Moon,
  MousePointer2,
  Package as PackageIcon,
  PackagePlus,
  Paintbrush,
  Palette,
  PanelTop,
  Proportions,
  Rocket,
  Rows3,
  Search,
  Server,
  Shapes,
  SlidersHorizontal,
  SlidersVertical,
  Sparkles,
  Spline,
  SquareMenu,
  SquareStack,
  Sun,
  Table,
  Target,
  TextCursor,
  TextCursorInput,
  ToggleLeft,
  Type,
  Wand2,
  WandSparkles,
  Workflow,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { version } from '../../package.json';
import Box from '../../src/box';
import Button from '../../src/components/button';
import Flex from '../../src/components/flex';
import Icon from '../../src/components/icon';
import BrandMark from '../components/brandMark';
import SearchTrigger from '../components/searchTrigger';
import SiteLink from '../components/siteLink';
import { RELEASES_PATH } from '../site/releases';
import { prefetchPage } from './routePages';
import SectionNav from './sectionNav';

interface SidebarProps {
  onClose?: () => void;
  onSearch: () => void;
}

export default function Sidebar({ onClose, onSearch }: SidebarProps) {
  return (
    <Box
      height="fit-screen"
      theme={{
        dark: { bgImage: 'gradient-sidebar-dark', bgColor: 'base-900', borderColor: 'base-800' },
        light: { bgImage: 'gradient-sidebar', borderColor: 'base-200' },
      }}
      br={1}
      display="flex"
      d="column"
      overflow="hidden"
    >
      {/* Header */}
      <Flex ai="center" jc="space-between" p={4} bb={1} theme={{ dark: { borderColor: 'base-800' }, light: { borderColor: 'base-100' } }}>
        <Flex ai="center" gap={3}>
          <NavLink to="/">
            <BrandMark size={10} shadow />
          </NavLink>
          <Box>
            <NavLink to="/">
              <Box fontWeight={700} fontSize={16} theme={{ dark: { color: 'white' }, light: { color: 'base-900' } }}>
                Box Kite
              </Box>
            </NavLink>
            {/* Which version these pages document, and the notes for it — the site documents the
                current release only, so this is the whole of G5's version selector. */}
            <SiteLink
              to={`${RELEASES_PATH}/${version}`}
              label={`Version ${version} — what changed in it`}
              display="block"
              fontSize={11}
              textDecoration="none"
              theme={{
                dark: { color: 'base-500', hover: { color: 'base-300' } },
                light: { color: 'base-400', hover: { color: 'base-600' } },
              }}
              hover={{ textDecoration: 'underline' }}
            >
              v{version}
            </SiteLink>
          </Box>
        </Flex>
        <Button
          clean
          cursor="pointer"
          p={2}
          borderRadius={2}
          lg={{ display: 'none' }}
          theme={{ dark: { color: 'base-400' }, light: { color: 'base-500' } }}
          onClick={onClose}
        >
          <Icon size={4.5} label="Close the menu">
            <X />
          </Icon>
        </Button>
      </Flex>

      <Box px={3} pt={3}>
        <SearchTrigger onOpen={onSearch} />
      </Box>

      {/* On a phone the section bar has no room in the header, so its links open the drawer instead. */}
      <Box px={3} pt={3} lg={{ display: 'none' }}>
        <SectionNav placement="drawer" />
      </Box>

      {/* Navigation */}
      <Box flex1 overflow="auto" pt={3} pb={4} px={3}>
        {/* The library's own headline, so it is the first thing in the nav rather than a row in a list. */}
        <Box mb={4}>
          <NavLink to="/ai-context">
            {({ isActive }) => (
              <Flex
                ai="center"
                gap={3}
                py={2.5}
                px={3}
                borderRadius={2}
                cursor={isActive ? 'default' : 'pointer'}
                bgImage={isActive ? 'gradient-primary' : 'none'}
                theme={{
                  dark: {
                    bgColor: isActive ? undefined : 'accent-950',
                    color: isActive ? 'white' : 'accent-300',
                    borderColor: 'accent-800',
                  },
                  light: {
                    bgColor: isActive ? undefined : 'accent-50',
                    color: isActive ? 'white' : 'accent-600',
                    borderColor: 'accent-200',
                  },
                }}
                b={isActive ? 0 : 1}
                fontWeight={500}
                fontSize={14}
              >
                <Icon
                  size={4}
                  theme={{
                    dark: { color: isActive ? 'white' : 'accent-400' },
                    light: { color: isActive ? 'white' : 'accent-500' },
                  }}
                >
                  <Bot />
                </Icon>
                <Box flex1>Built for AI</Box>
                <Box
                  px={2}
                  py={0.5}
                  borderRadius={10}
                  fontSize={10}
                  fontWeight={600}
                  theme={{
                    dark: { bgColor: isActive ? 'white' : 'accent-800', color: isActive ? 'accent-600' : 'accent-300' },
                    light: { bgColor: isActive ? 'white' : 'accent-200', color: 'accent-600' },
                  }}
                >
                  MCP
                </Box>
              </Flex>
            )}
          </NavLink>
        </Box>

        {/* Getting Started */}
        <MenuSection label="Getting Started">
          <MenuItem to="/" icon={<BookOpen />}>
            Introduction
          </MenuItem>
          <MenuItem to="/start-with-ai" icon={<Zap />}>
            Start with AI
          </MenuItem>
          <MenuItem to="/start-a-project" icon={<Rocket />}>
            Start a project
          </MenuItem>
          <MenuItem to="/installation" icon={<Download />}>
            Installation
          </MenuItem>
          <MenuItem to="/playground" icon={<CirclePlay />}>
            Playground
          </MenuItem>
          <MenuItem to="/showcase" icon={<LayoutList />}>
            Showcase
          </MenuItem>
          <MenuItem to="/blocks" icon={<Blocks />}>
            Blocks
          </MenuItem>
          <MenuItem to="/registry" icon={<PackagePlus />}>
            shadcn registry
          </MenuItem>
          <MenuItem to="/releases" icon={<Rocket />}>
            Releases
          </MenuItem>
          <MenuItem to="/theme-setup" icon={<Paintbrush />}>
            Theme Setup
          </MenuItem>
          <MenuItem to="/server-components" icon={<Server />}>
            Server Components
          </MenuItem>
        </MenuSection>

        {/* What a model does at runtime, as opposed to what it writes — which is the highlighted link above. */}
        <MenuSection label="Working with AI" defaultOpen>
          <MenuItem to="/ai-eval" icon={<Target />}>
            AI eval
          </MenuItem>
          <MenuItem to="/generative-ui" icon={<WandSparkles />}>
            Generative UI
          </MenuItem>
          <MenuItem to="/interop" icon={<Workflow />}>
            Interop
          </MenuItem>
          <MenuItem to="/agent" icon={<Bot />}>
            Agent
          </MenuItem>
        </MenuSection>

        {/* Core */}
        <MenuSection label="Core" defaultOpen>
          <MenuItem to="/box" icon={<BoxIcon />}>
            Box
          </MenuItem>
          <MenuItem to="/box-functions" icon={<Wrench />}>
            Box functions
          </MenuItem>
          <MenuItem to="/svg" icon={<Spline />}>
            SVG
          </MenuItem>
          <MenuItem to="/icon" icon={<Shapes />}>
            Icon
          </MenuItem>
          <MenuItem to="/charts" icon={<ChartSpline />}>
            Charts
          </MenuItem>
          <MenuItem to="/diagrams" icon={<Workflow />}>
            Diagrams
          </MenuItem>
          <MenuItem to="/animation" icon={<Sparkles />}>
            Animation
          </MenuItem>
          <MenuItem to="/motion" icon={<Wand2 />}>
            Motion Showcase
          </MenuItem>
          <MenuItem to="/variants" icon={<SlidersHorizontal />}>
            State Variants
          </MenuItem>
          <MenuItem to="/pseudo-elements" icon={<Highlighter />}>
            Pseudo-Elements
          </MenuItem>
          <MenuItem to="/container-queries" icon={<Proportions />}>
            Container Queries
          </MenuItem>
          <MenuItem to="/anchor" icon={<Anchor />}>
            Anchor Positioning
          </MenuItem>
          <MenuItem to="/gradients-shadows" icon={<Blend />}>
            Gradients & Effects
          </MenuItem>
          <MenuItem to="/rtl" icon={<Languages />}>
            Right to Left
          </MenuItem>
          <MenuItem to="/escape-hatch" icon={<DoorOpen />}>
            Escape Hatch
          </MenuItem>
        </MenuSection>

        {/* Components */}
        <MenuSection label="Components" defaultOpen>
          <MenuItem to="/button" icon={<MousePointer2 />}>
            Button
          </MenuItem>
          <MenuItem to="/textbox" icon={<TextCursor />}>
            Textbox
          </MenuItem>
          <MenuItem to="/textarea" icon={<AlignLeft />}>
            Textarea
          </MenuItem>
          <MenuItem to="/checkbox" icon={<CheckSquare />}>
            Checkbox
          </MenuItem>
          <MenuItem to="/radiobutton" icon={<Circle />}>
            Radio Button
          </MenuItem>
          <MenuItem to="/switch" icon={<ToggleLeft />}>
            Switch
          </MenuItem>
          <MenuItem to="/tooltip" icon={<MessageSquare />}>
            Tooltip
          </MenuItem>
          <MenuItem to="/popover" icon={<PanelTop />}>
            Popover
          </MenuItem>
          <MenuItem to="/dialog" icon={<SquareStack />}>
            Dialog
          </MenuItem>
          <MenuItem to="/menu" icon={<SquareMenu />}>
            Menu
          </MenuItem>
          <MenuItem to="/tabs" icon={<Columns3 />}>
            Tabs
          </MenuItem>
          <MenuItem to="/accordion" icon={<ListCollapse />}>
            Accordion
          </MenuItem>
          <MenuItem to="/list" icon={<ListIcon />}>
            List
          </MenuItem>
          <MenuItem to="/slider" icon={<SlidersVertical />}>
            Slider
          </MenuItem>
          <MenuItem to="/dates" icon={<CalendarClock />}>
            Dates and times
          </MenuItem>
          <MenuItem to="/date-field" icon={<TextCursorInput />}>
            DateField
          </MenuItem>
          <MenuItem to="/calendar" icon={<CalendarDays />}>
            Calendar
          </MenuItem>
          <MenuItem to="/date-picker" icon={<CalendarRange />}>
            DatePicker
          </MenuItem>
          <MenuItem to="/progress" icon={<LoaderCircle />}>
            Progress
          </MenuItem>
          <MenuItem to="/toaster" icon={<BellRing />}>
            Toaster
          </MenuItem>
          <MenuItem to="/overlay" icon={<Layers />}>
            Overlay
          </MenuItem>
          <MenuItem to="/combobox" icon={<Search />}>
            Combobox
          </MenuItem>
          <MenuItem to="/dropdown" icon={<ChevronDown />}>
            Dropdown
          </MenuItem>
          <MenuItem to="/dashboard" icon={<LayoutDashboard />}>
            Dashboard
          </MenuItem>
          <MenuItem to="/datagrid" icon={<Table />}>
            Data Grid
          </MenuItem>
          <MenuItem to="/benchmark" icon={<Gauge />}>
            Benchmark
          </MenuItem>
        </MenuSection>

        {/* Layout */}
        <MenuSection label="Layout" defaultOpen>
          <MenuItem to="/flex" icon={<Rows3 />}>
            Flex
          </MenuItem>
          <MenuItem to="/grid" icon={<LayoutGrid />}>
            Grid
          </MenuItem>
        </MenuSection>

        {/* Extensions */}
        <MenuSection label="Extensions" defaultOpen>
          <MenuItem to="/style-grouping" icon={<Type />}>
            Style Grouping
          </MenuItem>
        </MenuSection>

        {/* Resources */}
        <MenuSection label="Resources">
          <MenuItem to="/colors" icon={<Palette />}>
            Colors
          </MenuItem>
        </MenuSection>
      </Box>

      {/* Footer */}
      <Box p={4} bt={1} theme={{ dark: { borderColor: 'base-800' }, light: { borderColor: 'base-100' } }}>
        <Flex ai="center" jc="space-between">
          <Box fontSize={12} theme={{ dark: { color: 'base-500' }, light: { color: 'base-400' } }}>
            <Flex ai="center" gap={2}>
              <Icon size={3.5}>
                <Layers />
              </Icon>
              Theme
            </Flex>
          </Box>
          <ThemeButton />
        </Flex>
      </Box>
    </Box>
  );
}

// The only part of the sidebar that reads the theme, so a switch re-renders this button rather than every link.
function ThemeButton() {
  const [theme, setTheme] = Box.useTheme();

  return (
    <Button
      clean
      cursor="pointer"
      p={2}
      px={3}
      borderRadius={2}
      theme={{
        dark: { bgColor: 'base-800', color: 'base-300' },
        light: { bgColor: 'base-100', color: 'base-600' },
      }}
      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      transitionDuration={150}
    >
      <Flex ai="center" gap={2}>
        <Icon size={3.5}>{theme === 'dark' ? <Sun /> : <Moon />}</Icon>
        <Box fontSize={12}>{theme === 'dark' ? 'Light' : 'Dark'}</Box>
      </Flex>
    </Button>
  );
}

interface MenuSectionProps {
  label: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}

function MenuSection({ label, children, defaultOpen = true }: MenuSectionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  // `interpolateSize` inherits, so declaring it on the group is what lets the panel below animate to
  // `height: auto`. Chromium-only; elsewhere the group snaps open.
  return (
    <Box mb={4} interpolateSize="allow-keywords">
      <Flex
        ai="center"
        jc="space-between"
        py={2}
        px={3}
        cursor="pointer"
        borderRadius={2}
        props={{ onClick: () => setIsOpen(!isOpen) }}
        transitionDuration={150}
      >
        <Box
          fontSize={11}
          fontWeight={600}
          textTransform="uppercase"
          letterSpacing={1}
          theme={{ dark: { color: 'base-500' }, light: { color: 'base-400' } }}
        >
          {label}
        </Box>
        <Box rotate={isOpen ? 0 : -90} transition="transform" transitionDuration={200}>
          <Icon size={3.5} theme={{ dark: { color: 'base-500' }, light: { color: 'base-400' } }}>
            <ChevronDown />
          </Icon>
        </Box>
      </Flex>
      {/* No `transition` group: the height *and* the opacity move, which is what the base `all` is. */}
      <Box height={isOpen ? 'auto' : 0} opacity={isOpen ? 1 : 0} overflow="hidden" transitionDuration={200}>
        <Box mt={1}>{children}</Box>
      </Box>
    </Box>
  );
}

interface MenuItemProps {
  to: string;
  icon: React.ReactElement;
  children: React.ReactNode;
}

function MenuItem({ to, icon, children }: MenuItemProps) {
  // A page is a dynamic import now, and /datagrid's chunk is nearly a megabyte — so it starts
  // downloading when the pointer arrives, not when the click does. On intent only: prefetching every
  // route on idle would put the whole site back in front of every reader.
  const prefetch = () => prefetchPage(to);

  return (
    <NavLink to={to} onPointerEnter={prefetch} onFocus={prefetch}>
      {({ isActive }) => (
        <Flex
          ai="center"
          gap={3}
          py={2}
          px={3}
          my={0.5}
          borderRadius={2}
          cursor={isActive ? 'default' : 'pointer'}
          bgImage={isActive ? 'gradient-primary' : 'none'}
          theme={{
            dark: { color: isActive ? 'white' : 'base-300' },
            light: { color: isActive ? 'white' : 'base-600' },
          }}
          fontWeight={isActive ? 500 : 400}
          fontSize={14}
        >
          <Icon
            size={4}
            theme={{
              dark: { color: isActive ? 'white' : 'base-500' },
              light: { color: isActive ? 'white' : 'base-400' },
            }}
          >
            {icon}
          </Icon>
          {children}
        </Flex>
      )}
    </NavLink>
  );
}
