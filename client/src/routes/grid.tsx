import { createFileRoute } from '@tanstack/react-router';
import '@/features/grid/styles/hexagon-grid.css';
import { Outlet } from '@tanstack/react-router';

export const Route = createFileRoute('/grid')({
  component: () => (
    <div className="w-full h-screen bg-gray-900">
      <Outlet />
    </div>
  ),
});
