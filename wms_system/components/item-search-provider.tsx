"use client";

import { createContext, useContext, useState, ReactNode } from "react";
import { ItemDetailModal } from "@/components/item-detail-modal";

type ItemSearchContextType = {
  openItemDetail: (partNumber: string) => void;
};

const ItemSearchContext = createContext<ItemSearchContextType | undefined>(undefined);

export function ItemSearchProvider({ children }: { children: ReactNode }) {
  const [selectedPartNumber, setSelectedPartNumber] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const openItemDetail = (partNumber: string) => {
    setSelectedPartNumber(partNumber);
    setModalOpen(true);
  };

  return (
    <ItemSearchContext.Provider value={{ openItemDetail }}>
      {children}
      <ItemDetailModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setSelectedPartNumber(null);
        }}
        partNumber={selectedPartNumber}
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

