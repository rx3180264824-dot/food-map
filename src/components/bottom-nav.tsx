"use client";

import { Map, PlusCircle, List } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TabName } from "@/types/app";

export type { TabName };

interface BottomNavProps {
  activeTab: TabName;
  onTabChange: (tab: TabName) => void;
}

export default function BottomNav({ activeTab, onTabChange }: BottomNavProps) {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 flex h-16 items-center border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      {/* 地图 Tab */}
      <button
        onClick={() => onTabChange("map")}
        className={cn(
          "flex flex-1 flex-col items-center justify-center gap-1 py-2 text-xs transition-colors",
          activeTab === "map"
            ? "text-primary"
            : "text-muted-foreground hover:text-foreground"
        )}
      >
        <Map className="h-5 w-5" />
        <span>地图</span>
      </button>

      {/* 打卡 Tab（中间突出 FAB） */}
      <div className="flex flex-1 flex-col items-center justify-center">
        <button
          onClick={() => onTabChange("add")}
          aria-label="新增打卡"
          className={cn(
            "flex h-12 w-12 items-center justify-center rounded-full shadow-lg transition-transform active:scale-95",
            activeTab === "add"
              ? "bg-primary/80 text-primary-foreground ring-2 ring-primary ring-offset-2"
              : "bg-primary text-primary-foreground"
          )}
        >
          <PlusCircle className="h-6 w-6" />
        </button>
      </div>

      {/* 列表 Tab */}
      <button
        onClick={() => onTabChange("list")}
        className={cn(
          "flex flex-1 flex-col items-center justify-center gap-1 py-2 text-xs transition-colors",
          activeTab === "list"
            ? "text-primary"
            : "text-muted-foreground hover:text-foreground"
        )}
      >
        <List className="h-5 w-5" />
        <span>列表</span>
      </button>
    </nav>
  );
}
