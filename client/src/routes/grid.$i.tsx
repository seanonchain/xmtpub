import { createFileRoute } from '@tanstack/react-router';
import '@/features/grid/styles/hexagon-grid.css';
import HexagonalCardLayout from '@/features/grid/components/HexagonalCardLayout';
import { shaderDefinitions } from '@/features/grid/lib/shaders/shaderDefinitions';

export const Route = createFileRoute('/grid/$i')({
  component: GridByShader,
});

function clampShaderIndex(i: number): number {
  if (Number.isNaN(i)) return 1;
  const max = shaderDefinitions.length - 1; // exclude Blank index 0 still counts in array
  if (i < 0) return 0;
  if (i > max) return max;
  return i;
}

function GridByShader() {
  const { i } = Route.useParams();
  const raw = Number(i);
  const shaderIndex = clampShaderIndex(raw);
  return (
    <div className="w-full h-screen bg-gray-900">
      <HexagonalCardLayout forceShaderIndex={shaderIndex} />
    </div>
  );
}

