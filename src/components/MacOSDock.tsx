import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

const COLORS = {
  background: '#EDF1F8',
  primary: '#5269D7',
  text: '#253047',
  muted: '#718099',
  glass: 'rgba(255,255,255,0.55)',
  border: 'rgba(255,255,255,0.85)',
  lavender: '#DCD4F2',
  blue: '#C9D9F6',
};

type IconName = keyof typeof Ionicons.glyphMap;
export interface DockItem {
  icon: IconName;
  label: string;
  active?: boolean;
  onPress: () => void;
}

// ─────────────────────────────────────────
// DOCK MAGNIFICATION SETTINGS — tune the feel here
// ─────────────────────────────────────────

const DOCK = {
  magnification: 0.75, // extra size of the icon under the cursor (0.75 → 1.75×)
  reach: 2.6, // how many icons away the cursor still has an effect
  sharpness: 1.4, // higher = growth concentrated on the icon under the cursor
  gap: 8, // space between icons, kept constant while they grow
  enterDuration: 160, // ms to grow when the cursor enters the dock
  leaveDuration: 260, // ms to shrink back when the cursor leaves
};

// ─────────────────────────────────────────
// MACOS-STYLE CONTINUOUS CURSOR DOCK ICON
// ─────────────────────────────────────────

function DockIcon({
  item,
  index,
  mouseY,
  activeAmount,
  hoveredIndex,
  setHoveredIndex,
  onTouchFocus,
  onTouchRelease,
  compact,
}: {
  item: DockItem;
  index: number;
  mouseY: Animated.Value;
  activeAmount: Animated.Value;
  hoveredIndex: number | null;
  setHoveredIndex: (value: number | null) => void;
  onTouchFocus: (index: number) => void;
  onTouchRelease: () => void;
  compact: boolean;
}) {
  const tooltipOpacity = useRef(new Animated.Value(0)).current;
  const tooltipTranslateX = useRef(new Animated.Value(-6)).current;

  const isHovered = hoveredIndex === index;

  const baseSize = compact ? 34 : 44;
  const maxGrow = baseSize * DOCK.magnification;

  // The size follows the cursor directly (no spring lag), like macOS.
  // Each icon's centre is measured in the dock's un-magnified layout,
  // so growing icons never shift the point the cursor is compared to.
  const { size, glyphScale, borderRadius, tooltipShift } = useMemo(() => {
    const step = baseSize + DOCK.gap;
    const center = index * step + baseSize / 2;
    const radius = step * DOCK.reach;

    const samples = 16;
    const inputRange: number[] = [];
    const outputRange: number[] = [];

    for (let i = -samples; i <= samples; i++) {
      const t = i / samples;
      const curve = Math.max(0, Math.cos((Math.abs(t) * Math.PI) / 2));

      inputRange.push(center + t * radius);
      outputRange.push(maxGrow * Math.pow(curve, DOCK.sharpness));
    }

    const grow = mouseY.interpolate({
      inputRange,
      outputRange,
      extrapolate: 'clamp',
    });

    const animatedSize = Animated.add(
      new Animated.Value(baseSize),
      Animated.multiply(grow, activeAmount)
    );

    const sizeRange = [baseSize, baseSize + maxGrow];

    return {
      size: animatedSize,
      glyphScale: animatedSize.interpolate({
        inputRange: sizeRange,
        outputRange: [1, 1 + DOCK.magnification],
      }),
      borderRadius: animatedSize.interpolate({
        inputRange: sizeRange,
        outputRange: [baseSize * 0.32, (baseSize + maxGrow) * 0.32],
      }),
      tooltipShift: animatedSize.interpolate({
        inputRange: sizeRange,
        outputRange: [0, maxGrow],
      }),
    };
  }, [mouseY, activeAmount, index, baseSize, maxGrow]);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(tooltipOpacity, {
        toValue: isHovered ? 1 : 0,
        duration: 140,
        useNativeDriver: false,
      }),
      Animated.spring(tooltipTranslateX, {
        toValue: isHovered ? 0 : -6,
        friction: 8,
        tension: 160,
        useNativeDriver: false,
      }),
    ]).start();
  }, [isHovered, tooltipOpacity, tooltipTranslateX]);

  const touchHandlers =
    Platform.OS === 'web'
      ? {}
      : {
          onPressIn: () => onTouchFocus(index),
          onPressOut: onTouchRelease,
        };

  return (
    // Width stays fixed so the dock panel never widens; height grows in
    // layout so neighbours are pushed apart and the gap stays constant.
    <Animated.View
      style={[
        styles.dockItemWrapper,
        {
          width: baseSize,
          height: size,
          zIndex: isHovered ? 100 : 1,
        },
      ]}
    >
      {item.active && <View style={styles.activeIndicatorDot} />}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={item.label}
        onHoverIn={() => setHoveredIndex(index)}
        onHoverOut={() => setHoveredIndex(null)}
        onPress={item.onPress}
        style={styles.dockHitArea}
        {...touchHandlers}
      >
        {/* Grows out to the right, away from the screen edge */}
        <Animated.View
          style={[
            styles.dockIcon,
            item.active && styles.activeDockIcon,
            { width: size, height: size, borderRadius },
          ]}
        >
          <Animated.View style={{ transform: [{ scale: glyphScale }] }}>
            <Ionicons
              name={item.icon}
              size={compact ? 19 : 23}
              color={item.active ? '#FFFFFF' : COLORS.text}
            />
          </Animated.View>
        </Animated.View>
      </Pressable>

      {Platform.OS === 'web' && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.tooltip,
            {
              opacity: tooltipOpacity,
              transform: [
                { translateX: Animated.add(tooltipTranslateX, tooltipShift) },
                { translateY: -15 },
              ],
            },
          ]}
        >
          <Text style={styles.tooltipText}>{item.label}</Text>
        </Animated.View>
      )}
    </Animated.View>
  );
}

interface MacOSDockProps {
  items: DockItem[];
  displayName: string;
  compact: boolean;
}

export default function MacOSDock({ items: dockItems, displayName, compact }: MacOSDockProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const iconsContainerRef = useRef<View>(null);

  // Cursor position over the dock (in un-magnified coordinates) and how
  // strongly the magnification is applied (0 = off, 1 = full).
  const dockMouseY = useRef(new Animated.Value(-9999)).current;
  const dockActive = useRef(new Animated.Value(0)).current;

  function animateDock(toValue: number) {
    Animated.timing(dockActive, {
      toValue,
      duration: toValue ? DOCK.enterDuration : DOCK.leaveDuration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }

  function handleDockPointerMove(e: any) {
    if (Platform.OS !== 'web') return;

    const clientY = e?.nativeEvent?.clientY ?? e?.clientY;
    if (typeof clientY !== 'number') return;

    const node = iconsContainerRef.current as any;
    if (!node || typeof node.getBoundingClientRect !== 'function') return;

    const rect = node.getBoundingClientRect();

    // The dock is vertically centred, so when icons grow the stack expands
    // equally up and down. Undo that to get the un-magnified top edge,
    // otherwise the icons chase the cursor and jitter.
    const base = compact ? 34 : 44;
    const restingHeight = dockItems.length * (base + DOCK.gap) - DOCK.gap;
    const restingTop = rect.top + (rect.height - restingHeight) / 2;

    // setValue updates the animation directly without re-rendering React.
    dockMouseY.setValue(clientY - restingTop);
  }

  function handleDockPointerEnter() {
    animateDock(1);
  }

  function handleDockPointerLeave() {
    animateDock(0);
    setHoveredIndex(null);
  }

  // Touch devices: magnify around the pressed icon.
  function handleDockTouchFocus(index: number) {
    const base = compact ? 34 : 44;
    dockMouseY.setValue(index * (base + DOCK.gap) + base / 2);
    setHoveredIndex(index);
    animateDock(1);
  }

  function handleDockTouchRelease() {
    setHoveredIndex(null);
    animateDock(0);
  }

  const webDockHandlers =
    Platform.OS === 'web'
      ? {
          onMouseEnter: handleDockPointerEnter,
          onMouseMove: handleDockPointerMove,
          onMouseLeave: handleDockPointerLeave,
        }
      : {};

  return (
        <View
          style={[styles.dockPosition, compact && styles.compactDockPosition]}
        >
          <View
            {...webDockHandlers}
            style={[
              styles.dock,
              Platform.OS === 'web' && (styles.webGlassDock as any),
            ]}
          >
            {Platform.OS !== 'web' && (
              <BlurView intensity={40} tint="light" style={styles.dockBlur} />
            )}

            <LinearGradient
              colors={['#8498FF', '#5263CE']}
              style={[styles.logo, compact && styles.compactDockIcon]}
            >
              <Ionicons name="mail" size={compact ? 21 : 26} color="#FFFFFF" />
            </LinearGradient>

            <View style={styles.dockDivider} />

            {/* Cursor-reactive icon stack */}
            <View ref={iconsContainerRef} style={styles.dockIconsStack}>
              {dockItems.map((item, index) => (
                <DockIcon
                  key={item.label}
                  item={item}
                  index={index}
                  mouseY={dockMouseY}
                  activeAmount={dockActive}
                  hoveredIndex={hoveredIndex}
                  setHoveredIndex={setHoveredIndex}
                  onTouchFocus={handleDockTouchFocus}
                  onTouchRelease={handleDockTouchRelease}
                  compact={compact}
                />
              ))}
            </View>

            <View style={styles.dockDivider} />

            <View style={styles.profileAvatar}>
              <Text style={styles.profileAvatarText}>
                {displayName.charAt(0).toUpperCase()}
              </Text>
            </View>
          </View>
        </View>
  );
}

const styles = StyleSheet.create({
  // Floating translucent macOS sidebar
  dockPosition: {
    position: 'absolute',
    left: 20,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    zIndex: 100,
  },
  compactDockPosition: {
    left: 8,
  },
  dock: {
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 14,
    gap: 8,
    borderRadius: 28,
    borderWidth: 1.2,
    borderColor: 'rgba(255,255,255,0.92)',
    backgroundColor: 'rgba(255,255,255,0.34)',
    shadowColor: '#2B3B5E',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.18,
    shadowRadius: 28,
    elevation: 10,
  },
  webGlassDock: {
    backdropFilter: 'blur(24px) saturate(180%)',
    WebkitBackdropFilter: 'blur(24px) saturate(180%)',
    boxShadow:
      '0 14px 32px rgba(43, 59, 94, 0.16), inset 0 1px 1px rgba(255, 255, 255, 0.9)',
  } as any,
  dockBlur: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 28,
    overflow: 'hidden',
  },
  dockIconsStack: {
    alignItems: 'center',
    gap: DOCK.gap,
  },
  logo: {
    width: 46,
    height: 46,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 3,
  },
  dockDivider: {
    width: 28,
    height: 1,
    backgroundColor: 'rgba(100,120,160,0.22)',
    marginVertical: 3,
  },
  dockItemWrapper: {
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'flex-start',
    overflow: 'visible',
  },
  activeIndicatorDot: {
    position: 'absolute',
    left: -6,
    width: 4,
    height: 14,
    borderRadius: 2,
    backgroundColor: COLORS.primary,
  },
  dockHitArea: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  dockIcon: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.85)',
    shadowColor: '#34466C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
  },
  compactDockIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
  },
  activeDockIcon: {
    backgroundColor: COLORS.primary,
    borderColor: 'rgba(255,255,255,0.45)',
    shadowColor: COLORS.primary,
    shadowOpacity: 0.34,
    shadowRadius: 10,
  },
  tooltip: {
    position: 'absolute',
    left: '100%',
    marginLeft: 16,
    top: '50%',
    backgroundColor: 'rgba(37, 48, 71, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 9,
    minWidth: 104,
    zIndex: 200,
    shadowColor: '#1E273B',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
  },
  tooltipText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    letterSpacing: 0.2,
  },
  profileAvatar: {
    width: 32,
    height: 32,
    borderRadius: 12,
    backgroundColor: '#DCE4F8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileAvatarText: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: '700',
  },
});
