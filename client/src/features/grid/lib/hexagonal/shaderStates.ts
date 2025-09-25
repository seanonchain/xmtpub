/**
 * State management for hexagon tiles and shader animations
 */

// What the hexagon tile represents
export enum HexagonTileState {
  Empty = 'empty',       // Unclickable, dimmed, no content
  Blank = 'blank',       // Purchasable, shows "+" icon
  Active = 'active'      // Has an agent/shader deployed
}

// How the shader is currently displayed
export enum ShaderViewState {
  Hidden = 'hidden',           // No shader visible (shows orb)
  Expanding = 'expanding',     // Transitioning from orb to shader
  Expanded = 'expanded',       // Shader visible in hexagon
  Collapsing = 'collapsing',   // Transitioning from shader to orb
  Fullscreen = 'fullscreen'    // Shader in modal view
}

// Animation timing constants (in ms)
export const ANIMATION_TIMINGS = {
  orbBrighten: 250,      // Phase 1: Symbol brightening
  orbCompress: 250,      // Phase 2: Orb compression
  shaderFadeIn: 50,      // Delay before shader opacity
  shaderFadeOut: 200,    // Shader fade out duration
  orbExpand: 250,        // Orb expansion back to normal
  totalDuration: 500     // Total animation duration
} as const;

// Properties for orb display
export interface OrbDisplayProps {
  visible: boolean;
  scale: number;        // 0.1 = compressed, 1 = normal
  whiteness: number;    // 0 = metallic, 1 = white
  brightness: number;   // 1 = normal, 3 = bright
}

// Properties for shader display
export interface ShaderDisplayProps {
  visible: boolean;
  opacity: number;      // 0-1
  expanded: boolean;    // Whether to use expanded positioning
  size: number;         // Size in pixels
  clickable: boolean;   // Whether shader can be clicked
}

// Complete animation state
export interface ShaderAnimationState {
  viewState: ShaderViewState;
  orb: OrbDisplayProps;
  shader: ShaderDisplayProps;
}

// State transition map - defines valid transitions
export const STATE_TRANSITIONS: Record<ShaderViewState, ShaderViewState[]> = {
  [ShaderViewState.Hidden]: [ShaderViewState.Expanding],
  [ShaderViewState.Expanding]: [ShaderViewState.Expanded],
  [ShaderViewState.Expanded]: [ShaderViewState.Collapsing, ShaderViewState.Fullscreen],
  [ShaderViewState.Collapsing]: [ShaderViewState.Hidden],
  [ShaderViewState.Fullscreen]: [ShaderViewState.Expanded, ShaderViewState.Collapsing]
};

// Check if a state transition is valid
export function isValidTransition(from: ShaderViewState, to: ShaderViewState): boolean {
  return STATE_TRANSITIONS[from]?.includes(to) ?? false;
}

// Get initial animation state based on tile state
export function getInitialAnimationState(tileState: HexagonTileState): ShaderAnimationState {
  const showOrb = tileState !== HexagonTileState.Empty;
  
  return {
    viewState: ShaderViewState.Hidden,
    orb: {
      visible: showOrb,
      scale: 1,
      whiteness: 0,
      brightness: 1
    },
    shader: {
      visible: false,
      opacity: 0,
      expanded: false,
      size: 288, // Default size
      clickable: false
    }
  };
}

// Get animation state for a specific view state
export function getAnimationStateForView(
  viewState: ShaderViewState,
  shaderSize: number = 288
): ShaderAnimationState {
  switch (viewState) {
    case ShaderViewState.Hidden:
      return {
        viewState,
        orb: { visible: true, scale: 1, whiteness: 0, brightness: 1 },
        shader: { visible: false, opacity: 0, expanded: false, size: shaderSize, clickable: false }
      };
    
    case ShaderViewState.Expanding:
      return {
        viewState,
        orb: { visible: true, scale: 0.1, whiteness: 1, brightness: 3 },
        shader: { visible: true, opacity: 0, expanded: true, size: shaderSize, clickable: false }
      };
    
    case ShaderViewState.Expanded:
      return {
        viewState,
        orb: { visible: false, scale: 0.1, whiteness: 1, brightness: 3 },
        shader: { visible: true, opacity: 1, expanded: true, size: shaderSize, clickable: true }
      };
    
    case ShaderViewState.Collapsing:
      return {
        viewState,
        orb: { visible: true, scale: 0.1, whiteness: 1, brightness: 1 },
        shader: { visible: false, opacity: 0, expanded: false, size: shaderSize, clickable: false }
      };
    
    case ShaderViewState.Fullscreen:
      return {
        viewState,
        orb: { visible: false, scale: 0.1, whiteness: 1, brightness: 3 },
        shader: { visible: true, opacity: 1, expanded: true, size: shaderSize * 2, clickable: false }
      };
  }
}