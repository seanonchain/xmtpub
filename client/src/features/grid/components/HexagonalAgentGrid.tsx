/**
 * Main hexagonal grid component for agent display with shaders
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { cn } from '@/lib/utils';
import HexagonCellRefactored from './HexagonCellRefactored';
type HexagonState = 'active' | 'blank' | 'empty' | 'void';
import { hexToPixel, hexToKey, getCenterHexagonPositions } from '../lib/hexagonal/coordinates';
import type { HexCoordinate, HexagonLayout } from '../lib/hexagonal/coordinates';
import { findBlankHexagons } from '../lib/hexagonal/neighbors';
import { generateMultipleHexagonColors, getGrayscalePhases } from '@shared/shaders/colorGenerator';
import type { HexagonColors } from '@shared/shaders/colorGenerator';
import { getWeightedRandomShader, shaderDefinitions } from '@shared/shaders/shaderDefinitions';
import { SHADER_NAMES } from '@shared/shaders/types';
import { phaseToRGB, rgbToString } from '@shared/shaders/phaseToRGB';
import ShaderRenderer from '../lib/shaders/ShaderRenderer';
// import HexagonTestModal from './HexagonTestModal';

// Fixed shader mapping for initial hexes (optional)
// If not needed, keep empty and weighted random will be used.
// const fixedShaderIndices: number[] = [];

// Physics constants (matching HTML implementation)
const MIN_VELOCITY = 0.2;
const FRICTION = 0.9;
const VELOCITY_THRESHOLD = 0.3;
const VELOCITY_HISTORY_SIZE = 5;

// Hexagon dimensions - 20% larger (144px instead of 120px)
const HEX_SIDE_LENGTH = 144; // Standard side length for all hexagon sides (20% larger than 120)
const HEX_SIZE = HEX_SIDE_LENGTH; // For regular hexagon, radius = side length
// CORRECTED: Flat-top hexagon dimensions
const HEX_WIDTH = 2 * HEX_SIZE; // 288px (width of flat-top hexagon)
const HEX_HEIGHT = Math.sqrt(3) * HEX_SIZE; // ~249.42px (height of flat-top hexagon)
// Note: For perfect tiling, hexagons overlap horizontally

interface Position {
  x: number;
  y: number;
}

interface HexagonData {
  state: HexagonState;
  shaderIndex: number;
  colors: HexagonColors;
}

interface GridState {
  offset: Position;
  velocity: Position;
  isDragging: boolean;
  hasDragged: boolean;  // Track if actual dragging occurred
  startPos: Position;
  lastPos: Position;
  lastMoveTime: number;
  velocityHistory: Position[];
}

export interface HexagonalAgentGridProps {
  layout?: HexagonLayout;
  onHexagonClick?: (hex: HexCoordinate, data: HexagonData) => void;
  onPurchaseHexagon?: (hex: HexCoordinate) => Promise<boolean>;
  className?: string;
  initialPattern?: 'default' | 'centerOnly';
  // When provided, all active tiles use this shader index
  forceShaderIndex?: number;
  // Whether the purchase modal is currently open (pauses hover collapse)
  purchaseModalOpen?: boolean;
}

export const HexagonalAgentGrid: React.FC<HexagonalAgentGridProps> = ({
  layout = { size: HEX_SIZE, orientation: 'flat' },
  onHexagonClick,
  className,
  initialPattern = 'default',
  forceShaderIndex,
  purchaseModalOpen = false
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const animationFrameRef = useRef<number | null>(null);
  const [expandedHexagon, setExpandedHexagon] = useState<string | null>(null);
  const [fullscreenModal, setFullscreenModal] = useState<{
    isOpen: boolean;
    hexKey: string | null;
    shaderIndex: number;
    colors: number[];
    colorNames: string[];
    primaryColor: { r: number; g: number; b: number };
  }>({
    isOpen: false,
    hexKey: null,
    shaderIndex: 0,
    colors: [],
    colorNames: [],
    primaryColor: { r: 255, g: 255, b: 255 }
  });
  
  // Grid state
  const [gridState, setGridState] = useState<GridState>({
    offset: { x: 0, y: 0 },
    velocity: { x: 0, y: 0 },
    isDragging: false,
    hasDragged: false,
    startPos: { x: 0, y: 0 },
    lastPos: { x: 0, y: 0 },
    lastMoveTime: 0,
    velocityHistory: []
  });

  // Hexagon data storage
  const [hexagonData, setHexagonData] = useState<Map<string, HexagonData>>(new Map());
  // Active hexagons set was unused; compute blanks directly from initialized actives
  const [blankHexagons, setBlankHexagons] = useState<Set<string>>(new Set());

  // Initialize hexagons
  useEffect(() => {
    const centerPositions = getCenterHexagonPositions();
    const newHexagonData = new Map<string, HexagonData>();
    const newActiveHexagons = new Set<string>();

    if (initialPattern === 'centerOnly') {
      // Only center is active; neighbors will be blank and purchasable
      const center = centerPositions[0]!;
      const centerKey = hexToKey(center);
      const shaderIndex = forceShaderIndex ?? 12; // default to Auroral when not forced (adjusted after removal)
      const colorCount = (shaderDefinitions[shaderIndex] as any)?.colorCount ?? 1;
      const centerColors = generateMultipleHexagonColors(1, colorCount);
      newHexagonData.set(centerKey, {
        state: 'active',
        shaderIndex,
        colors: centerColors[0]!
      });
      newActiveHexagons.add(centerKey);
    } else {
      const nonBlankCount = shaderDefinitions.length - 1; // exclude Blank (index 0)
      centerPositions.forEach((pos, index) => {
        const key = hexToKey(pos);
        // If forced, use the forced shader across the grid
        let shaderIndex: number;
        if (typeof forceShaderIndex === 'number') {
          shaderIndex = forceShaderIndex;
        } else {
          // Spiral order provided by getCenterHexagonPositions: center, inner ring, outer ring
          // Assign sequential shaders starting with Phosphor (1) for center, then increment.
          // After we've used all shaders once, fall back to weighted random.
          if (index < nonBlankCount) {
            shaderIndex = 1 + index; // 0->1(Phosphor), 1->2(Siri), ...
          } else {
            shaderIndex = getWeightedRandomShader();
          }
        }
        const colorCount = (shaderDefinitions[shaderIndex] as any)?.colorCount ?? 1;
        const [hexColors] = generateMultipleHexagonColors(1, colorCount);
        newHexagonData.set(key, {
          state: 'active',
          shaderIndex,
          colors: hexColors!
        });
        newActiveHexagons.add(key);
      });
    }

    setHexagonData(newHexagonData);

    // Calculate blank hexagons (purchasable)
    const blanks = findBlankHexagons(newActiveHexagons);
    setBlankHexagons(blanks);
  }, [initialPattern]);

  // Calculate visible hexagons - EXACTLY matching HTML implementation
  const calculateVisibleHexagons = useCallback(() => {
    if (!containerRef.current) {
      return [];
    }
    
    const rect = containerRef.current.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    
    // Calculate the range of hexagons needed
    // const centerX = -gridState.offset.x;
    // const centerY = -gridState.offset.y;
    
    // Calculate how many hexagons we need in each direction
    const hexRadius = Math.ceil(Math.max(width, height) / HEX_SIZE) + 2;
    
    const visibleHexagons: Array<{ q: number; r: number; pixelX: number; pixelY: number }> = [];
    
    // Generate hexagons in a hexagonal pattern
    for (let q = -hexRadius; q <= hexRadius; q++) {
      for (let r = -hexRadius; r <= hexRadius; r++) {
        const s = -q - r;
        if (Math.abs(s) <= hexRadius) {
          const pixel = hexToPixel({ q, r }, layout);
          const screenX = pixel.x + gridState.offset.x + width / 2;
          const screenY = pixel.y + gridState.offset.y + height / 2;
          
          // Check if hexagon is visible with margin
          if (screenX > -HEX_WIDTH * 1.5 && screenX < width + HEX_WIDTH * 1.5 &&
              screenY > -HEX_HEIGHT * 1.5 && screenY < height + HEX_HEIGHT * 1.5) {
            // Store the raw pixel coordinates (without viewport offset)
            visibleHexagons.push({ q, r, pixelX: pixel.x, pixelY: pixel.y });
          }
        }
      }
    }
    
    return visibleHexagons;
  }, [gridState.offset, layout]);

  // Get data for a hexagon
  const getHexagonData = useCallback((hex: HexCoordinate): HexagonData => {
    const key = hexToKey(hex);
    
    // Check if we have stored data
    if (hexagonData.has(key)) {
      return hexagonData.get(key)!;
    }
    
    // Check if it's a blank hexagon
    if (blankHexagons.has(key)) {
      return {
        state: 'blank',
        shaderIndex: 0, // Blank shader is index 0
        colors: { phases: getGrayscalePhases(), names: [] }
      };
    }
    
    // Default to void (background beyond blanks): unclickable, no shader
    return {
      state: 'void',
      shaderIndex: 0,
      colors: { phases: [], names: [] }
    };
  }, [hexagonData, blankHexagons]);

  // Smooth camera pan animation (unused utility retained for reference)
  // const panToHexagon = useCallback((hex: HexCoordinate) => {
  //   // Implementation removed to satisfy lints; kept for reference.
  // }, [layout]);

  // Animation loop - matching HTML
  const animate = useCallback(() => {
    const { velocity } = gridState;
    const speed = Math.sqrt(velocity.x * velocity.x + velocity.y * velocity.y);
    
    if (speed < MIN_VELOCITY) {
      setGridState(prev => ({ ...prev, velocity: { x: 0, y: 0 } }));
      return;
    }
    
    let deceleration = FRICTION;
    if (speed < VELOCITY_THRESHOLD) {
      deceleration = FRICTION * (speed / VELOCITY_THRESHOLD);
    }
    
    setGridState(prev => ({
      ...prev,
      offset: {
        x: prev.offset.x + prev.velocity.x,
        y: prev.offset.y + prev.velocity.y
      },
      velocity: {
        x: prev.velocity.x * deceleration,
        y: prev.velocity.y * deceleration
      }
    }));
    
    animationFrameRef.current = requestAnimationFrame(animate);
  }, [gridState]);

  // Mouse/touch handlers
  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }
    
    setGridState(prev => ({
      ...prev,
      isDragging: true,
      hasDragged: false,  // Reset drag flag
      startPos: {
        x: e.clientX - prev.offset.x,
        y: e.clientY - prev.offset.y
      },
      lastPos: { x: e.clientX, y: e.clientY },
      lastMoveTime: Date.now(),
      velocity: { x: 0, y: 0 },
      velocityHistory: []
    }));
  }, []);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!gridState.isDragging) return;
    
    const currentTime = Date.now();
    const timeDelta = currentTime - gridState.lastMoveTime;
    
    if (timeDelta > 0) {
      // Check if we've moved enough to consider it a drag (threshold of 5 pixels)
      const dragDistance = Math.sqrt(
        Math.pow(e.clientX - gridState.lastPos.x, 2) + 
        Math.pow(e.clientY - gridState.lastPos.y, 2)
      );
      
      const rawVelocity = {
        x: (e.clientX - gridState.lastPos.x) / timeDelta,
        y: (e.clientY - gridState.lastPos.y) / timeDelta
      };
      
      const velocityHistory = [...gridState.velocityHistory, rawVelocity];
      if (velocityHistory.length > VELOCITY_HISTORY_SIZE) {
        velocityHistory.shift();
      }
      
      const smoothedVelocity = velocityHistory.reduce(
        (acc, vel) => ({
          x: acc.x + vel.x / velocityHistory.length,
          y: acc.y + vel.y / velocityHistory.length
        }),
        { x: 0, y: 0 }
      );
      
      setGridState(prev => ({
        ...prev,
        offset: {
          x: e.clientX - prev.startPos.x,
          y: e.clientY - prev.startPos.y
        },
        velocity: smoothedVelocity,
        lastPos: { x: e.clientX, y: e.clientY },
        lastMoveTime: currentTime,
        velocityHistory,
        hasDragged: prev.hasDragged || dragDistance > 5  // Mark as dragged if moved more than 5px
      }));
    }
  }, [gridState.isDragging, gridState.lastPos, gridState.lastMoveTime, gridState.velocityHistory]);

  const handlePointerUp = useCallback(() => {
    if (!gridState.isDragging) return;
    
    setGridState(prev => ({
      ...prev,
      isDragging: false,
      velocity: {
        x: prev.velocity.x * 16,
        y: prev.velocity.y * 16
      }
    }));
    
    animationFrameRef.current = requestAnimationFrame(animate);
  }, [gridState.isDragging, animate]);

  // Collapse any hovered blank when leaving the grid area entirely
  const handleContainerLeave = useCallback(() => {
    if (!expandedHexagon) return;
    if (purchaseModalOpen) return;
    if (blankHexagons.has(expandedHexagon)) {
      setExpandedHexagon(null);
    }
  }, [expandedHexagon, blankHexagons, purchaseModalOpen]);

  // Cleanup animation on unmount
  useEffect(() => {
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, []);

  // Handle ESC key to close modal or collapse expanded shader
  useEffect(() => {
    const handleEscKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (fullscreenModal.isOpen) {
        setFullscreenModal(prev => ({ ...prev, isOpen: false }));
        setExpandedHexagon(null);
      } else if (expandedHexagon) {
        setExpandedHexagon(null);
      }
    };

    window.addEventListener('keydown', handleEscKey);
    return () => window.removeEventListener('keydown', handleEscKey);
  }, [fullscreenModal.isOpen, expandedHexagon]);

  // Get visible hexagons
  const visibleHexagons = calculateVisibleHexagons();

  return (
    <>
      {/* Note: No fullscreen backdrop while a shader is expanded inline.
          This preserves grid dragging and allows other hexes to remain clickable.
          Collapse or switch shaders via ESC or direct hex clicks. */}
      
      {/* Grid container */}
      <div
        ref={containerRef}
        className={cn(
          'hexagonal-grid',
          gridState.isDragging && 'cursor-grabbing',
          className
        )}
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          overflow: 'hidden'
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handleContainerLeave}
      >
        <div
          className="grid-content"
          style={{
            position: 'absolute',
            width: '100%',
            height: '100%'
          }}
        >
          {visibleHexagons.map(hex => {
            const key = hexToKey({ q: hex.q, r: hex.r });
            const data = getHexagonData({ q: hex.q, r: hex.r });
            const isExpanded = expandedHexagon === key;
            
            // Calculate position for proper hexagon centering
            // For flat-top hexagons, we need to center based on actual dimensions
            
            return (
              <div
                key={key}
                className="hex-wrapper absolute flex items-center justify-center pointer-events-none"
                style={{
                  width: `${HEX_WIDTH}px`,
                  height: `${HEX_HEIGHT}px`,
                  // Use absolute positioning based on calculated coordinates
                  left: `calc(50% + ${hex.pixelX + gridState.offset.x}px)`,
                  top: `calc(50% + ${hex.pixelY + gridState.offset.y}px)`,
                  // Center the hexagon on its position
                  transform: 'translate(-50%, -50%)',
                  willChange: 'transform',
                  // Higher z-index when expanded so shader can overflow above neighbors
                  zIndex: isExpanded ? 1000 : 1
                }}
              >
                <div className="pointer-events-auto" style={{ width: '100%', height: '100%' }}>
                  <HexagonCellRefactored
                    state={data.state}
                    shaderIndex={data.shaderIndex}
                    colors={data.colors.phases}
                    colorNames={data.colors.names}
                    purchaseModalOpen={purchaseModalOpen}
                    position={{ q: hex.q, r: hex.r }}
                    size={HEX_SIZE}
                    width={HEX_WIDTH}
                    height={HEX_HEIGHT}
                    isExpanded={isExpanded}
                    inModal={fullscreenModal.isOpen && fullscreenModal.hexKey === key}
                    onExpand={() => {
                      // Don't expand if we just finished dragging
                      if (gridState.hasDragged) {
                        setGridState(prev => ({ ...prev, hasDragged: false }));
                        return;
                      }
                      if (!isExpanded && (data.state === 'active' || data.state === 'blank')) {
                        setExpandedHexagon(key);
                        // For blank tiles, expansion on hover should NOT open purchase modal
                        // Purchase modal will be opened on shader click via onModalRequest
                      }
                    }}
                    onCollapse={() => {
                      // Don't collapse if we just finished dragging
                      if (gridState.hasDragged) {
                        setGridState(prev => ({ ...prev, hasDragged: false }));
                        return;
                      }
                      setExpandedHexagon(null);
                    }}
                    onModalRequest={() => {
                      if (data.state === 'blank') {
                        // For blank tiles, clicking the shader should open the purchase modal
                        onHexagonClick?.({ q: hex.q, r: hex.r }, data);
                        return;
                      }
                      const primaryColor = phaseToRGB(data.colors.phases[0]);
                      setFullscreenModal({
                        isOpen: true,
                        hexKey: key,
                        shaderIndex: data.shaderIndex,
                        colors: data.colors.phases,
                        colorNames: data.colors.names,
                        primaryColor
                      });
                    }}
                    onModalClose={() => {
                      setFullscreenModal(prev => ({ ...prev, isOpen: false }));
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
      
      {/* Fullscreen Modal - Rendered at root level */}
      {fullscreenModal.isOpen && (
        <>
          {/* Backdrop with blur effect */}
          <div 
            onClick={() => {
              setFullscreenModal(prev => ({ ...prev, isOpen: false }));
              setExpandedHexagon(null); // Also close the expanded hexagon
            }}
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: 'rgba(0, 0, 0, 0.85)',
              backdropFilter: 'blur(8px)',
              WebkitBackdropFilter: 'blur(8px)',
              zIndex: 50000,
              cursor: 'pointer'
            }}
          />
          
          {/* Modal Content */}
          <div style={{
            position: 'fixed',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: window.innerWidth < 768 ? '95vw' : '90vw',
            height: window.innerWidth < 768 ? '90vh' : '80vh',
            maxWidth: '1400px',
            maxHeight: '900px',
            background: 'linear-gradient(135deg, #1a1a1a 0%, #0f0f0f 50%, #050505 100%)',
            border: '2px solid rgba(255, 255, 255, 0.1)',
            borderRadius: '12px',
            zIndex: 50001,
            display: 'flex',
            flexDirection: window.innerWidth < 768 ? 'column' : 'row',
            overflow: 'visible', // Allow shader to overflow the modal boundaries
            boxShadow: '0 25px 50px rgba(0, 0, 0, 0.5)'
          }}>
            {/* Left side - Shader */}
            <div style={{
              width: window.innerWidth < 768 ? '100%' : '50%',
              height: window.innerWidth < 768 ? '50%' : '100%',
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'transparent', // Removed gradient to avoid clipping visibility
              overflow: 'visible' // Allow shader to overflow
            }}>
              {/* Shader container that can be larger than modal */}
              <div style={{
                position: 'absolute',
                width: window.innerWidth < 768 ? '120%' : '150%', // 150% of the left section width
                height: window.innerWidth < 768 ? '120%' : '150%', // 150% of the left section height
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <ShaderRenderer
                  shaderIndex={fullscreenModal.shaderIndex}
                  colors={fullscreenModal.colors}
                  width={window.innerWidth < 768 ? window.innerWidth : Math.min(900, window.innerWidth * 0.6)}
                  height={window.innerWidth < 768 ? window.innerHeight * 0.5 : Math.min(900, window.innerHeight * 0.9)}
                  isPaused={false}
                  startTimeOffset={0}
                  className="absolute inset-0"
                />
              </div>
            </div>
            
            {/* Right side - Content */}
            <div style={{
              width: window.innerWidth < 768 ? '100%' : '50%',
              height: window.innerWidth < 768 ? '50%' : '100%',
              padding: '40px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              position: 'relative',
              overflowY: 'auto'
            }}>
              {/* Close button */}
              <button
                onClick={() => {
                  setFullscreenModal(prev => ({ ...prev, isOpen: false }));
                  setExpandedHexagon(null); // Trigger full deactivation
                }}
                style={{
                  position: 'absolute',
                  top: 20,
                  right: 20,
                  width: 40,
                  height: 40,
                  background: 'rgba(255, 255, 255, 0.1)',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  borderRadius: '50%',
                  color: 'white',
                  fontSize: 24,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'all 0.2s ease'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'rgba(255, 255, 255, 0.2)';
                  e.currentTarget.style.transform = 'scale(1.1)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'rgba(255, 255, 255, 0.1)';
                  e.currentTarget.style.transform = 'scale(1)';
                }}
              >
                ×
              </button>
              
              {/* Shader info */}
              <h2 style={{
                fontSize: window.innerWidth < 768 ? '24px' : '32px',
                fontWeight: 'bold',
                marginBottom: '16px',
                color: 'white'
              }}>
                {`${SHADER_NAMES[fullscreenModal.shaderIndex] || 'Shader'} • #${fullscreenModal.shaderIndex}`}
              </h2>
              
              <p style={{
                fontSize: window.innerWidth < 768 ? '14px' : '16px',
                color: 'rgba(255, 255, 255, 0.7)',
                marginBottom: '24px',
                lineHeight: 1.6
              }}>
                WebGL shader visualization with dynamic color phases and real-time rendering.
                This shader uses mathematical functions to create mesmerizing visual patterns.
              </p>
              
              {/* Symbol display */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '16px',
                marginBottom: '24px'
              }}>
                <div style={{
                  width: 60,
                  height: 60,
                  borderRadius: '50%',
                  background: 'rgba(255, 255, 255, 0.05)',
                  border: '2px solid rgba(255, 255, 255, 0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '24px',
                  color: rgbToString(fullscreenModal.primaryColor)
                }}>
                  {[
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
                  ][fullscreenModal.shaderIndex] || '◯'}
                </div>
                <div>
                  <div style={{ color: 'white', fontSize: '14px', fontWeight: 'bold' }}>
                    Symbol Identifier
                  </div>
                  <div style={{ color: 'rgba(255, 255, 255, 0.5)', fontSize: '12px' }}>
                    Unique glyph for this shader instance
                  </div>
                </div>
              </div>

              {/* Colors info */}
              <div style={{ marginBottom: '24px' }}>
                <div style={{ color: 'white', fontSize: '14px', fontWeight: 'bold', marginBottom: 8 }}>
                  Colors
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                  {fullscreenModal.colors.map((phase, idx) => {
                    const rgb = phaseToRGB(phase);
                    const name = fullscreenModal.colorNames?.[idx];
                    return (
                      <div key={`${phase}-${idx}`} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{
                          width: 20,
                          height: 20,
                          borderRadius: 4,
                          background: rgbToString(rgb),
                          border: '1px solid rgba(255,255,255,0.2)'
                        }} />
                        <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: 12 }}>
                          {name ? name : `Phase ${idx+1}`} 
                          <span style={{ color: 'rgba(255,255,255,0.5)' }}>
                            {` • ${rgbToString(rgb)}`}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              
              {/* Action buttons */}
              <div style={{
                display: 'flex',
                gap: '12px',
                marginTop: 'auto'
              }}>
                <button
                  style={{
                    padding: '12px 24px',
                    background: 'rgba(255, 255, 255, 0.1)',
                    border: '1px solid rgba(255, 255, 255, 0.2)',
                    borderRadius: '8px',
                    color: 'white',
                    fontSize: '14px',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'rgba(255, 255, 255, 0.15)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'rgba(255, 255, 255, 0.1)';
                  }}
                >
                  Configure
                </button>
                <button
                  style={{
                    padding: '12px 24px',
                    background: `linear-gradient(135deg, ${rgbToString(fullscreenModal.primaryColor, 0.3)}, ${rgbToString(fullscreenModal.primaryColor, 0.2)})`,
                    border: `1px solid ${rgbToString(fullscreenModal.primaryColor, 0.5)}`,
                    borderRadius: '8px',
                    color: 'white',
                    fontSize: '14px',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-2px)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'translateY(0)';
                  }}
                >
                  Export
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
};

export default HexagonalAgentGrid;
