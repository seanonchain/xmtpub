/**
 * Refactored hexagon cell component with clean state management
 */

import React, { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import ShaderRenderer from '../lib/shaders/ShaderRenderer';
import { phaseToRGB, rgbToString } from '@shared/shaders/phaseToRGB';
import { useShaderAnimation } from '../hooks/useShaderAnimation';
import { HexagonTileState, ShaderViewState } from '../lib/hexagonal/shaderStates';
import { SHADER_NAMES } from '@shared/shaders/types';

export interface HexagonCellProps {
  state: 'active' | 'blank' | 'empty' | 'void';
  shaderIndex?: number;
  colors?: number[]; // Phase values
  colorNames?: string[];
  position: { q: number; r: number };
  size?: number;
  width?: number;
  height?: number;
  isExpanded?: boolean;
  inModal?: boolean;
  onExpand?: () => void;
  onCollapse?: () => void;
  onModalRequest?: () => void;
  onModalClose?: () => void;
  purchaseModalOpen?: boolean;
  className?: string;
}

const HexagonCellRefactored: React.FC<HexagonCellProps> = ({
  state,
  shaderIndex = 0,
  colors = [0, 2.094, 4.188],
  position,
  size = 144,
  width,
  height,
  isExpanded = false,
  inModal = false,
  onExpand,
  onCollapse,
  onModalRequest,
  onModalClose,
  purchaseModalOpen,
}) => {
  // Calculate dimensions
  const hexWidth = width ?? 2 * size;
  const hexHeight = height ?? Math.sqrt(3) * size;
  const shaderTimeOffset = useRef(Math.random() * 10);
  const [hidePlus, setHidePlus] = useState(false);
  
  // Map state to enum
  const tileState = (state === 'empty' || state === 'void') 
    ? HexagonTileState.Empty 
    : state === 'blank' 
      ? HexagonTileState.Blank 
      : HexagonTileState.Active;
  
  // Use animation hook
  const { animationState } = useShaderAnimation({
    tileState,
    isExpanded,
    inModal,
    shaderIndex,
    onModalRequest,
    onModalClose
  });
  // Reset plus when returning to hidden state
  useEffect(() => {
    if (animationState.viewState === ShaderViewState.Hidden && state === 'blank') {
      setHidePlus(false);
    }
  }, [animationState.viewState, state]);
  
  // Get colors
  const primaryColor = state === 'blank'
    ? { r: 160, g: 160, b: 160 }
    : state === 'void'
      ? { r: 140, g: 140, b: 140 }
      : phaseToRGB(colors[0] || 0);
  // Unified neutral border color for all cells by default
  const neutralBorder = 'rgb(160,160,160)';
  
  // Component event handlers
  const handleHexClick = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    
    if (state === 'empty') return;
    
    // Determine what to do based on animation state
    if (animationState.viewState === ShaderViewState.Hidden) {
      onExpand?.();
    } else if (animationState.viewState === ShaderViewState.Expanded) {
      // When shader is expanded, clicking the hex opens modal
      onModalRequest?.();
    }
  };
  
  // Get symbol for shader
  const getShaderSymbol = () => {
    const symbols = [
      ' ',  // 0 - Blank
      '◈',  // 1 - Phosphor
      '⬡',  // 2 - Siri
      '◉',  // 3 - Quantum
      '✦',  // 4 - Nebula
      '▲',  // 5 - Accretion
      '◆',  // 6 - Cube
      '✪',  // 7 - Orbital
      '╬',  // 8 - Orb
      '◐',  // 9 - Radiant
      '⊕',  // 10 - Gimbal
      '⊛',  // 11 - Cosmic
      '✧',  // 12 - Auroral
      '⚡',  // 13 - Storm
    ];
    return symbols[shaderIndex] || '◯';
  };
  
  // Compute labels/tooltips
  const shaderName = SHADER_NAMES[shaderIndex] || 'Shader';
  const aria = state === 'empty'
    ? `Empty hexagon at position ${position.q}, ${position.r}`
    : state === 'blank'
    ? `Purchasable hexagon at position ${position.q}, ${position.r}`
    : `Active hexagon at position ${position.q}, ${position.r} with ${shaderName}`;

  return (
    <div style={{ position: 'relative', width: `${hexWidth}px`, height: `${hexHeight}px` }}>
      {/* Hexagon with clip-path */}
      <div
        className={cn(
          'hex-container',
          state === 'empty' && 'empty',
          state === 'blank' && 'blank-purchasable'
        )}
        onMouseEnter={() => {
          // For active and blank tiles: hover should expand the shader
          if ((state === 'blank' || state === 'active') && animationState.viewState === ShaderViewState.Hidden) {
            onExpand?.();
          }
        }}
        onMouseDown={() => {
          // Hide plus immediately on press to mimic active behavior
          if (state === 'blank') setHidePlus(true);
        }}
        onMouseLeave={() => {
          // Collapse on leave for both blank and active, unless purchase modal is open
          if ((state === 'blank' || state === 'active') && !purchaseModalOpen && animationState.viewState !== ShaderViewState.Hidden) {
            onCollapse?.();
          }
          if (state === 'blank') setHidePlus(false);
        }}
        onClick={handleHexClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleHexClick(e);
          }
        }}
        role="button"
        tabIndex={0}
        aria-label={aria}
        aria-expanded={isExpanded}
        aria-disabled={state === 'empty' || state === 'void'}
        style={{
          width: `${hexWidth}px`,
          height: `${hexHeight}px`,
          clipPath: `polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%)`,
          opacity: state === 'empty' ? 0.3 : 1,
          pointerEvents: (state === 'empty' || state === 'void') ? 'none' : 'auto',
          cursor: animationState.viewState === ShaderViewState.Expanded ? 'pointer' : 'default',
          position: 'relative',
          zIndex: animationState.viewState === ShaderViewState.Expanded ? 9995 : 1
        }}
      >
        {/* Hexagon Tile Background */}
        <div className="hex-tile" style={{
          position: 'absolute',
          width: '100%',
          height: '100%',
          background: (state === 'empty')
            ? 'rgba(0, 0, 0, 0.3)'
            : (state === 'blank' || state === 'void')
              ? 'linear-gradient(135deg, rgba(40,40,40,0.8) 0%, rgba(30,30,30,0.85) 50%, rgba(20,20,20,0.9) 100%)'
              : 'linear-gradient(135deg, #1a1a1a 0%, #0f0f0f 50%, #050505 100%)',
          // Background should be under the shimmer ::before overlay
          zIndex: 0
        }} />
        
        {/* Hexagon border - neutral by default when shader is hidden */}
        {(state !== 'empty') && !animationState.shader.visible && (
          <svg 
            style={{
              position: 'absolute',
              width: '100%',
              height: '100%',
              pointerEvents: 'none',
              // Above shimmer overlay, below orb symbol
              zIndex: 3
            }}
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            <polygon
              points="25,0 75,0 100,50 75,100 25,100 0,50"
              fill="none"
              stroke={neutralBorder}
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        )}
        
        {/* Colored border overlay when shader is active */}
        {animationState.shader.visible && state !== 'blank' && (
          <svg 
            style={{
              position: 'absolute',
              width: '140%',
              height: '140%',
              top: '-20%',
              left: '-20%',
              pointerEvents: 'none',
              zIndex: 9999
            }}
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            <polygon
              points="25,0 75,0 100,50 75,100 25,100 0,50"
              fill="none"
              stroke={rgbToString(primaryColor)}
              strokeWidth="14"
              strokeLinejoin="miter"
              vectorEffect="non-scaling-stroke"
            />
            <polygon
              points="25,0 75,0 100,50 75,100 25,100 0,50"
              fill="none"
              stroke={rgbToString(primaryColor)}
              strokeOpacity={0.85}
              strokeWidth="6"
              strokeLinejoin="miter"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        )}
        
        {/* CSS Orb */}
        {animationState.orb.visible && (
          <div className="css-orb" style={{
            width: '100%',
            height: '100%',
            position: 'absolute',
            top: 0,
            left: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 3,
            pointerEvents: 'none'
          }}>
            <div style={{
              width: '70px',
              height: '70px',
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              {state !== 'empty' && (
                <div 
                  className="css-orb-inner"
                  style={{
                    width: '70px',
                    height: '70px',
                    borderRadius: '50%',
                    position: 'absolute',
                    transform: `scale(${animationState.orb.scale})`,
                    transition: 'transform 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                    boxShadow: animationState.orb.whiteness > 0.5 ? 
                      `0 0 ${20 * animationState.orb.whiteness}px rgba(255, 255, 255, ${animationState.orb.whiteness}),
                       0 0 ${40 * animationState.orb.whiteness}px rgba(255, 255, 255, ${animationState.orb.whiteness * 0.5})` :
                      `0 8px 20px rgba(0, 0, 0, 0.8),
                       0 4px 10px rgba(0, 0, 0, 0.6),
                       inset 0 2px 5px rgba(255, 255, 255, 0.2)`,
                    background: animationState.orb.whiteness > 0 ? 
                      `radial-gradient(circle at 50% 50%, 
                        rgba(255, 255, 255, ${animationState.orb.whiteness}) 0%, 
                        rgba(255, 255, 255, ${0.9 * animationState.orb.whiteness}) 100%)` :
                      `radial-gradient(circle at 35% 25%, 
                        rgba(255, 255, 255, 0.95) 0%, 
                        rgba(255, 255, 255, 0.5) 5%, 
                        transparent 25%),
                      radial-gradient(circle at 50% 50%, 
                        #4a4a4a 0%, 
                        #2a2a2a 30%, 
                        #0a0a0a 70%,
                        #000000 100%)`,
                    overflow: 'hidden'
                  }}
                >
                  {/* Symbol */}
                  <div 
                    style={{
                      position: 'absolute',
                      width: '100%',
                      height: '100%',
                      borderRadius: '50%',
                      fontSize: '24px',
                      fontFamily: 'monospace',
                      color: rgbToString(primaryColor),
                      textShadow: `0 0 ${5 * animationState.orb.brightness}px ${rgbToString(primaryColor)}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      opacity: 0.9 * animationState.orb.brightness,
                      filter: `brightness(${animationState.orb.brightness})`,
                      transition: 'all 0.25s cubic-bezier(0.25, 0.1, 0.25, 1)'
                    }}
                  >
                    {getShaderSymbol()}
                  </div>
                </div>
              )}
            </div>
            
            {/* + for blank hexagons */}
            {state === 'blank' && !hidePlus && (
              <div style={{
                position: 'absolute',
                fontSize: '29px',
                fontWeight: 'bold',
                color: '#a0a098',
                transform: `scale(${animationState.orb.scale})`,
                opacity: animationState.orb.visible ? 1 : 0,
                transition: 'transform 0.25s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.2s ease-in',
                pointerEvents: 'none'
              }}>+</div>
            )}
          </div>
        )}
      </div>
      
      {/* WebGL Shader - rendered outside clipped hexagon */}
      {animationState.shader.visible && !inModal && (
        <div 
          style={{
            position: animationState.shader.expanded ? 'fixed' : 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            // Scale container down by 40% for blank tiles to avoid overlap
            width: `${(state === 'blank' ? Math.round(animationState.shader.size * 0.6) : animationState.shader.size)}px`,
            height: `${(state === 'blank' ? Math.round(animationState.shader.size * 0.6) : animationState.shader.size)}px`,
            zIndex: animationState.shader.expanded ? 10000 : 500,
            background: 'transparent',
            borderRadius: shaderIndex === 8 && animationState.shader.expanded ? '50%' : '0px',
            pointerEvents: 'none', // Never capture clicks - let hexagon handle it
            opacity: animationState.shader.opacity,
            transition: 'opacity 0.2s ease-in',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
          <ShaderRenderer
            shaderIndex={shaderIndex}
            colors={colors}
            width={(state === 'blank' ? Math.round(animationState.shader.size * 0.6) : animationState.shader.size)}
            height={(state === 'blank' ? Math.round(animationState.shader.size * 0.6) : animationState.shader.size)}
            isPaused={!animationState.shader.expanded}
            startTimeOffset={shaderTimeOffset.current}
            className="absolute inset-0"
          />
        </div>
      )}
      
      {/* Active edge overlay above shader: colored line + glow */}
      {animationState.shader.visible && state !== 'blank' && (
        <svg
          style={{
            position: 'absolute',
            width: '100%',
            height: '100%',
            top: 0,
            left: 0,
            pointerEvents: 'none',
            zIndex: 10002,
            // Clip overlay to hex so glow doesn't extend to full square
            clipPath: 'polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%)',
          }}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          <polygon
            points="25,0 75,0 100,50 75,100 25,100 0,50"
            fill="none"
            stroke={rgbToString(primaryColor)}
            strokeWidth="3"  // 50% thinner line
            strokeLinejoin="miter"
            vectorEffect="non-scaling-stroke"
            style={{ filter: `drop-shadow(0 0 4px ${rgbToString(primaryColor, 0.7)})` }} // 50% smaller glow radius
          />
        </svg>
      )}
    </div>
  );
};

export default HexagonCellRefactored;
