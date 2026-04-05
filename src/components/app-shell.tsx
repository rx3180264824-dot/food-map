"use client";

import { useState } from "react";
import BottomNav from "@/components/bottom-nav";
import MapView from "@/components/views/map-view";
import AddView from "@/components/views/add-view";
import ListView from "@/components/views/list-view";
import type { TabName, SelectedLocation } from "@/types/app";

export default function AppShell() {
  const [activeTab, setActiveTab] = useState<TabName>("map");
  const [selectedLocation, setSelectedLocation] =
    useState<SelectedLocation | null>(null);

  // 每次打卡成功后自增，触发 MapView / ListView 重新拉取数据
  const [refetchKey, setRefetchKey] = useState(0);

  return (
    <div className="relative flex h-full flex-col">
      <main className="flex-1 overflow-hidden pb-16">
        <div className={activeTab === "map" ? "h-full" : "hidden"}>
          <MapView
            selectedLocation={selectedLocation}
            onLocationSelect={setSelectedLocation}
            onNavigateToAdd={() => setActiveTab("add")}
            refetchKey={refetchKey}
            onDeleteSuccess={() => setRefetchKey((k) => k + 1)}
          />
        </div>

        <div className={activeTab === "add" ? "h-full" : "hidden"}>
          <AddView
            selectedLocation={selectedLocation}
            onSuccess={() => {
              setSelectedLocation(null);
              setActiveTab("map");
              setRefetchKey((k) => k + 1); // 触发地图和列表刷新
            }}
          />
        </div>

        <div className={activeTab === "list" ? "h-full" : "hidden"}>
          <ListView refetchKey={refetchKey} />
        </div>
      </main>

      <BottomNav activeTab={activeTab} onTabChange={setActiveTab} />
    </div>
  );
}
