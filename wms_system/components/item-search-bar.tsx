"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Input } from "@/components/ui/input";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { useDebounce } from "@/lib/hooks/useDebounce";

type SearchResult = {
  id: number;
  part_number: string;
  description: string;
  project_code: string | null;
};

type ItemSearchBarProps = {
  onItemSelect: (partNumber: string) => void;
};

export function ItemSearchBar({ onItemSelect }: ItemSearchBarProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [showResults, setShowResults] = useState(false);
  const [dropdownPosition, setDropdownPosition] = useState({ top: 0, left: 0, width: 0 });
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  
  // Debounce search query to reduce API calls
  const debouncedQuery = useDebounce(searchQuery, 300);

  // Calculate dropdown position and close results when clicking outside
  useEffect(() => {
    const updatePosition = () => {
      if (inputRef.current) {
        const rect = inputRef.current.getBoundingClientRect();
        setDropdownPosition({
          top: rect.bottom + 8,
          left: 0,
          width: window.innerWidth,
        });
      }
    };

    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setShowResults(false);
      }
    };

    if (showResults) {
      updatePosition();
      window.addEventListener("resize", updatePosition);
      window.addEventListener("scroll", updatePosition, true);
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [showResults]);

  const handleSearch = useCallback(async (partNumber: string) => {
    if (!partNumber.trim()) {
      setSearchError("Please enter a part number");
      setShowResults(false);
      return;
    }

    try {
      setIsSearching(true);
      setSearchError(null);
      const supabase = await createClient();

      // Search for items by part number (case-insensitive)
      const { data, error } = await supabase
        .from("items")
        .select("id, part_number, description, project_code")
        .ilike("part_number", `%${partNumber.trim()}%`)
        .limit(100);

      if (error) {
        setSearchError(error.message || "Failed to search");
        setShowResults(false);
        return;
      }

      if (!data || data.length === 0) {
        setSearchError("No item found with this part number");
        setShowResults(false);
        return;
      }

      // Group by part_number to show single aggregated result per part number
      const groupedByPartNumber = new Map<string, SearchResult[]>();
      for (const item of data) {
        const partNum = item.part_number;
        if (!groupedByPartNumber.has(partNum)) {
          groupedByPartNumber.set(partNum, []);
        }
        groupedByPartNumber.get(partNum)!.push(item as SearchResult);
      }

      // Convert to array of unique part numbers (use first item from each group)
      const uniqueResults: SearchResult[] = Array.from(groupedByPartNumber.values()).map(group => group[0]);

      // If exactly one unique part number, open modal directly
      if (uniqueResults.length === 1) {
        onItemSelect(uniqueResults[0].part_number);
        setSearchQuery("");
        setShowResults(false);
      } else {
        // Multiple unique part numbers - show dropdown
        setSearchResults(uniqueResults);
        setShowResults(true);
      }
    } catch (err: unknown) {
      setSearchError(err instanceof Error ? err.message : "An error occurred");
      setShowResults(false);
    } finally {
      setIsSearching(false);
    }
  }, [onItemSelect]);

  const handleSelectResult = useCallback((partNumber: string) => {
    onItemSelect(partNumber);
    setSearchQuery("");
    setShowResults(false);
    setSearchResults([]);
  }, [onItemSelect]);

  // Trigger search when debounced query changes
  useEffect(() => {
    if (debouncedQuery.trim()) {
      handleSearch(debouncedQuery);
    } else {
      setSearchResults([]);
      setShowResults(false);
      setSearchError(null);
    }
  }, [debouncedQuery, handleSearch]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !isSearching && searchQuery.trim()) {
      handleSearch(searchQuery);
    }
  };

  const handleClear = () => {
    setSearchQuery("");
    setSearchError(null);
    setSearchResults([]);
    setShowResults(false);
    inputRef.current?.focus();
  };

  return (
    <>
      <div className="flex-1 max-w-md mx-auto" ref={containerRef}>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            ref={inputRef}
            type="text"
            placeholder="Search by part number..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchError(null);
              setShowResults(false);
            }}
            onKeyDown={handleKeyDown}
            onFocus={() => {
              if (searchResults.length > 0) {
                setShowResults(true);
              }
            }}
            className="pl-10 pr-10"
            disabled={isSearching}
          />
          {searchQuery && (
            <Button
              variant="ghost"
              size="sm"
              className="absolute right-1 top-1/2 transform -translate-y-1/2 h-6 w-6 p-0"
              onClick={handleClear}
            >
              <X className="h-3 w-3" />
            </Button>
          )}
        </div>
        {searchError && (
          <p className="mt-1 text-xs text-red-600">{searchError}</p>
        )}
      </div>

      {/* Search Results Dropdown - Full Viewport */}
      {showResults && searchResults.length > 0 && (
        <div
          ref={dropdownRef}
          className="fixed bg-background border-t shadow-lg z-50 overflow-y-auto"
          style={{
            top: `${dropdownPosition.top}px`,
            left: `${dropdownPosition.left}px`,
            width: `${dropdownPosition.width}px`,
            maxHeight: `calc(100vh - ${dropdownPosition.top}px - 16px)`,
          }}
        >
          <div className="max-w-4xl mx-auto py-4">
            <div className="text-sm font-medium text-muted-foreground px-4 mb-2">
              Search Results ({searchResults.length})
            </div>
            <div className="space-y-1">
              {searchResults.map((result, index) => (
                <button
                  key={index}
                  className="w-full text-left px-4 py-3 hover:bg-muted transition-colors border-b last:border-b-0"
                  onClick={() => handleSelectResult(result.part_number)}
                >
                  <div className="font-medium text-base">{result.part_number}</div>
                  <div className="text-sm text-muted-foreground mt-1">
                    {result.description}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

