"use client";

import { ItemSearchBar } from "@/components/item-search-bar";
import { useItemSearch } from "@/components/item-search-provider";

export function ItemSearchWrapper() {
  const { openItemDetail } = useItemSearch();
  return <ItemSearchBar onItemSelect={openItemDetail} />;
}

