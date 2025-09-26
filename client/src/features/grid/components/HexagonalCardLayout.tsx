/**
 * Complete hexagonal card layout with agent integration
 * This is the main component to use for the hexagonal shader grid
 */

import React, { useState, useCallback } from 'react';
import HexagonalAgentGrid from './HexagonalAgentGrid';
import type { HexCoordinate } from '../lib/hexagonal/coordinates';
import { cn } from '@/lib/utils';

interface PurchaseModalProps {
  position: HexCoordinate;
  onConfirm: () => void;
  onCancel: () => void;
}

const PurchaseModal: React.FC<PurchaseModalProps> = ({ position, onConfirm, onCancel }) => {
  return (
    <>
      <div 
        className="fixed inset-0 bg-black/50 z-[8000]" 
        onClick={(e) => {
          e.stopPropagation();
          onCancel();
        }} 
      />
      <div 
        className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[8100] bg-white rounded-lg shadow-2xl p-6 w-96 max-w-[90vw]"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-2xl font-bold mb-4">Purchase Hexagon</h2>
        <p className="text-gray-600 mb-6">
          Purchase hexagon at position ({position.q}, {position.r})?
        </p>
        <p className="text-sm text-gray-500 mb-6">
          This will mint an NFT and assign a random shader to your new agent slot.
        </p>
        <div className="flex gap-3 justify-end">
          <button
            onClick={onCancel}
            className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
          >
            Purchase
          </button>
        </div>
      </div>
    </>
  );
};

export const HexagonalCardLayout: React.FC<{ className?: string; forceShaderIndex?: number }> = ({ className, forceShaderIndex }) => {
  const [purchaseModal, setPurchaseModal] = useState<HexCoordinate | null>(null);

  // Only intercept clicks for blank (purchasable) hexagons.
  // Active hexagons use built-in shader expansion/fullscreen behavior.
  const handleHexagonClick = useCallback((hex: HexCoordinate, data: { state: 'active' | 'blank' | 'empty' | 'void' }) => {
    if (data.state === 'blank') {
      setPurchaseModal(hex);
    }
  }, []);

  const handlePurchaseHexagon = useCallback(async (hex: HexCoordinate): Promise<boolean> => {
    // In production, this would call your smart contract or API
    // The modal is already shown by handleHexagonClick for blank tiles
    // This function would be called after confirmation to actually process the purchase
    console.log('Processing purchase for hexagon at', hex);
    
    // Simulate async purchase process
    return new Promise((resolve) => {
      setTimeout(() => {
        // Return true to indicate successful purchase
        resolve(true);
      }, 500);
    });
  }, []);

  const confirmPurchase = useCallback(async () => {
    if (!purchaseModal) return;
    
    // Here you would actually mint the NFT and update the blockchain
    console.log('Purchasing hexagon at', purchaseModal);
    
    // Call the actual purchase handler
    const success = await handlePurchaseHexagon(purchaseModal);
    
    if (success) {
      console.log('Purchase successful!');
    }
    
    // Close the modal
    setPurchaseModal(null);
  }, [purchaseModal, handlePurchaseHexagon]);

  return (
    <div className={cn('hexagonal-card-layout', className)}>
      <HexagonalAgentGrid
        onHexagonClick={handleHexagonClick}
        onPurchaseHexagon={handlePurchaseHexagon}
        forceShaderIndex={forceShaderIndex}
        purchaseModalOpen={!!purchaseModal}
      />
      
      {purchaseModal && (
        <PurchaseModal
          position={purchaseModal}
          onConfirm={confirmPurchase}
          onCancel={() => setPurchaseModal(null)}
        />
      )}
      
    </div>
  );
};

export default HexagonalCardLayout;
