"use client";

import { createContext, useContext, useState, ReactNode } from "react";
import { ItemDetailModal } from "@/components/item-detail-modal";

type ItemSearchContextType = {
  openItemDetail: (itemId: number) => void;
};

const ItemSearchContext = createContext<ItemSearchContextType | undefined>(undefined);

export function ItemSearchProvider({ children }: { children: ReactNode }) {
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const openItemDetail = (itemId: number) => {
    setSelectedItemId(itemId);
    setModalOpen(true);
  };

  return (
    <ItemSearchContext.Provider value={{ openItemDetail }}>
      {children}
      <ItemDetailModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setSelectedItemId(null);
        }}
        itemId={selectedItemId}
      />
    </ItemSearchContext.Provider>
  );
}

export function useItemSearch() {
  const context = useContext(ItemSearchContext);
  if (context === undefined) {
    throw new Error("useItemSearch must be used within ItemSearchProvider");
  }
  return context;
}

