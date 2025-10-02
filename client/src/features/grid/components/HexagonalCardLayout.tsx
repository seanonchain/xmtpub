/**
 * Complete hexagonal card layout with agent integration
 * This is the main component to use for the hexagonal shader grid
 */

import React, { useState, useCallback } from 'react';
import HexagonalAgentGrid from './HexagonalAgentGrid';
import type { HexCoordinate } from '../lib/hexagonal/coordinates';
import { cn } from '@/lib/utils';
import Modal from '@/components/ui/Modal';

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

  const closePurchaseModal = useCallback(() => {
    setPurchaseModal(null);
  }, []);

  const confirmPurchase = useCallback(async () => {
    if (!purchaseModal) return;
    
    console.log('Purchasing hexagon at', purchaseModal);
    const success = await handlePurchaseHexagon(purchaseModal);
    if (success) {
      console.log('Purchase successful!');
    }
    closePurchaseModal();
  }, [purchaseModal, handlePurchaseHexagon, closePurchaseModal]);

  return (
    <div className={cn('hexagonal-card-layout', className)}>
      <HexagonalAgentGrid
        onHexagonClick={handleHexagonClick}
        onPurchaseHexagon={handlePurchaseHexagon}
        forceShaderIndex={forceShaderIndex}
        purchaseModalOpen={!!purchaseModal}
      />
      
      <Modal
        isOpen={!!purchaseModal}
        onClose={closePurchaseModal}
        ariaLabel={purchaseModal ? `Purchase hexagon at position (${purchaseModal.q}, ${purchaseModal.r})` : 'Purchase hexagon'}
      >
        {purchaseModal && (
          <div className="bg-white rounded-lg shadow-2xl p-6 w-96 max-w-[90vw]">
            <h2 className="text-2xl font-bold mb-4">Purchase Hexagon</h2>
            <p className="text-gray-600 mb-6">
              Purchase hexagon at position ({purchaseModal.q}, {purchaseModal.r})?
            </p>
            <p className="text-sm text-gray-500 mb-6">
              This will mint an NFT and assign a random shader to your new agent slot.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={closePurchaseModal}
                className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmPurchase}
                className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
              >
                Purchase
              </button>
            </div>
          </div>
        )}
      </Modal>
      
    </div>
  );
};

export default HexagonalCardLayout;
