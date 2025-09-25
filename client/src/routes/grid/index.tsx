import { createFileRoute } from '@tanstack/react-router';
import '@/features/grid/styles/hexagon-grid.css';
import HexagonalCardLayout from '@/features/grid/components/HexagonalCardLayout';

export const Route = createFileRoute('/grid/')({
  component: () => <HexagonalCardLayout />,
});

