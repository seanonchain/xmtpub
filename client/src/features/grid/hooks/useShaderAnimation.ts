/**
 * Hook for managing shader animation states and transitions
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  HexagonTileState,
  ShaderViewState,
  ANIMATION_TIMINGS,
  getInitialAnimationState,
  getAnimationStateForView,
  isValidTransition
} from '../lib/hexagonal/shaderStates';
import type { ShaderAnimationState } from '../lib/hexagonal/shaderStates';

interface UseShaderAnimationProps {
  tileState: HexagonTileState;
  isExpanded: boolean;
  inModal: boolean;
  shaderIndex: number;
  onModalRequest?: () => void;
  onModalClose?: () => void;
}

interface UseShaderAnimationReturn {
  animationState: ShaderAnimationState;
  handleClick: () => void;
  isAnimating: boolean;
}

export function useShaderAnimation({
  tileState,
  isExpanded,
  inModal,
  shaderIndex,
  onModalRequest,
  onModalClose
}: UseShaderAnimationProps): UseShaderAnimationReturn {
  // Get shader size based on index
  const shaderSize = (shaderIndex === 7 || shaderIndex === 11 || shaderIndex === 0) ? 360 : 288;
  
  // Initialize state
  const [animationState, setAnimationState] = useState<ShaderAnimationState>(
    () => getInitialAnimationState(tileState)
  );
  const [isAnimating, setIsAnimating] = useState(false);
  const timeoutRefs = useRef<ReturnType<typeof setTimeout>[]>([]);
  
  // Clear all timeouts
  const clearTimeouts = useCallback(() => {
    timeoutRefs.current.forEach(timeout => clearTimeout(timeout));
    timeoutRefs.current = [];
  }, []);
  
  // Add timeout with tracking
  const addTimeout = useCallback((callback: () => void, delay: number) => {
    const timeout = setTimeout(callback, delay);
    timeoutRefs.current.push(timeout);
    return timeout;
  }, []);
  
  // Transition to a new view state
  const transitionTo = useCallback((newViewState: ShaderViewState) => {
    setAnimationState(prev => {
      if (!isValidTransition(prev.viewState, newViewState)) {
        console.warn(`Invalid transition from ${prev.viewState} to ${newViewState}`);
        return prev;
      }
      return getAnimationStateForView(newViewState, shaderSize);
    });
  }, [shaderSize]);
  
  // Handle expansion (orb → shader)
  const handleExpand = useCallback(() => {
    if (isAnimating) return;
    
    setIsAnimating(true);
    clearTimeouts();
    
    // Immediately transition to Expanding so the shader mounts (opacity 0)
    // This pre-initializes WebGL on first click for heavy shaders (e.g., Gimbal)
    transitionTo(ShaderViewState.Expanding);
    // Subtle visual bump for the orb while we fade-in the shader
    setAnimationState(prev => ({
      ...prev,
      orb: { ...prev.orb, brightness: 3 }
    }));
    
    // Phase 1: Compress orb to white point
    addTimeout(() => {
      setAnimationState(prev => ({
        ...prev,
        orb: { ...prev.orb, scale: 0.1, whiteness: 1 }
      }));
    }, ANIMATION_TIMINGS.orbBrighten);
    
    // Phase 2: Hide orb, ensure shader is visible before fade-in completes
    addTimeout(() => {
      setAnimationState(prev => ({
        ...prev,
        orb: { ...prev.orb, visible: false },
        shader: { ...prev.shader, visible: true, expanded: true }
      }));
      
      // Slight delay for shader to initialize
      addTimeout(() => {
        transitionTo(ShaderViewState.Expanded);
        setIsAnimating(false);
      }, ANIMATION_TIMINGS.shaderFadeIn);
    }, ANIMATION_TIMINGS.orbBrighten + ANIMATION_TIMINGS.orbCompress);
  }, [isAnimating, clearTimeouts, addTimeout, transitionTo]);
  
  // Handle collapse (shader → orb)
  const handleCollapse = useCallback(() => {
    if (isAnimating) return;
    
    setIsAnimating(true);
    clearTimeouts();
    
    // Start collapsing
    transitionTo(ShaderViewState.Collapsing);
    
    // Phase 1: Fade out shader, show compressed white orb
    addTimeout(() => {
      setAnimationState(prev => ({
        ...prev,
        orb: { visible: true, scale: 0.1, whiteness: 1, brightness: 1 },
        shader: { ...prev.shader, visible: false, opacity: 0 }
      }));
      
      // Phase 2: Expand orb back to normal
      addTimeout(() => {
        setAnimationState(prev => ({
          ...prev,
          orb: { ...prev.orb, scale: 1, whiteness: 0 }
        }));
      }, 50);
      
      // Phase 3: Complete transition
      addTimeout(() => {
        transitionTo(ShaderViewState.Hidden);
        setIsAnimating(false);
      }, ANIMATION_TIMINGS.orbExpand);
    }, ANIMATION_TIMINGS.shaderFadeOut);
  }, [isAnimating, clearTimeouts, addTimeout, transitionTo]);
  
  // Handle click based on current state
  const handleClick = useCallback(() => {
    // Don't handle clicks for empty tiles
    if (tileState === HexagonTileState.Empty) return;
    
    // Don't handle clicks while animating
    if (isAnimating) return;
    
    const { viewState } = animationState;
    
    switch (viewState) {
      case ShaderViewState.Hidden:
        handleExpand();
        break;
      
      case ShaderViewState.Expanded:
        if (animationState.shader.clickable && onModalRequest) {
          onModalRequest();
        } else {
          handleCollapse();
        }
        break;
      
      case ShaderViewState.Fullscreen:
        if (onModalClose) {
          onModalClose();
        }
        break;
    }
  }, [tileState, isAnimating, animationState, handleExpand, handleCollapse, onModalRequest, onModalClose]);
  
  // React to external state changes
  useEffect(() => {
    const { viewState } = animationState;
    
    // Handle modal state
    if (inModal && viewState === ShaderViewState.Expanded) {
      transitionTo(ShaderViewState.Fullscreen);
    } else if (!inModal && viewState === ShaderViewState.Fullscreen) {
      transitionTo(ShaderViewState.Expanded);
    }
    
    // Handle expansion state
    if (isExpanded && viewState === ShaderViewState.Hidden) {
      handleExpand();
    } else if (!isExpanded && viewState === ShaderViewState.Expanded) {
      handleCollapse();
    }
  }, [isExpanded, inModal, animationState, transitionTo, handleExpand, handleCollapse]);
  
  // Cleanup timeouts on unmount
  useEffect(() => {
    return () => {
      clearTimeouts();
    };
  }, [clearTimeouts]);
  
  return {
    animationState,
    handleClick,
    isAnimating
  };
}
