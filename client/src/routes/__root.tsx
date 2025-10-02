import { createRootRoute, Outlet } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";
import UnicornIntro from "@/components/UnicornIntro";
import AppSidebar from "@/components/AppSidebar";

export const Route = createRootRoute({
	component: () => (
		<div className="flex h-screen bg-background/70">
			{/* Global Sidebar */}
			<AppSidebar />
			{/* Page Content */}
			<div className="flex-1 min-w-0 relative">
				<UnicornIntro />
				<Outlet />
			</div>
			<TanStackRouterDevtools />
		</div>
	),
});
