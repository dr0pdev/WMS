"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { createClient } from "@/lib/supabase/client";

type SerialSelectionModalProps = {
  open: boolean;
  onClose: () => void;
  onConfirm: (selectedSerialIds: number[]) => void;
  partNumber: string;
  projectCode: string;
  requiredQuantity: number;
  alreadySelected: number[];
};

type SerialRow = {
  serial_id: number;
  serial_number: string;
};

export function SerialSelectionModal({ 
  open, 
  onClose, 
  onConfirm, 
  partNumber, 
  projectCode, 
  requiredQuantity,
  alreadySelected 
}: SerialSelectionModalProps) {
  const [serials, setSerials] = useState<SerialRow[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>(alreadySelected);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!open) {
      setSerials([]);
      setSelectedIds(alreadySelected);
      setSearch("");
      setError(null);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const supabase = await createClient();

        // First get the item_id for this part_number and project
        const { data: itemData, error: itemError } = await supabase
          .from("items")
          .select("id")
          .eq("part_number", partNumber)
          .eq("project_code", Number(projectCode))
          .maybeSingle();
        
        if (itemError) throw itemError;
        if (!itemData) throw new Error("Item not found for this project");

        // Get available serials for this item
        const { data, error } = await supabase
          .from("item_serials")
          .select("serial_id, serial_number")
          .eq("item_id", itemData.id);

        if (error) throw error;

        // Filter out already issued serials by checking issue_serials
        const { data: issuedSerials } = await supabase
          .from("issue_serials")
          .select("serial_id")
          .in("serial_id", (data || []).map(s => s.serial_id));

        const issuedSerialIds = new Set((issuedSerials || []).map(s => s.serial_id));
        const availableSerials = (data || []).filter(s => !issuedSerialIds.has(s.serial_id));

        if (!cancelled) {
          setSerials(availableSerials);
        }
      } catch (e: unknown) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load serials");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [open, partNumber, projectCode, alreadySelected]);

  const filteredSerials = serials.filter(serial =>
    serial.serial_number.toLowerCase().includes(search.toLowerCase())
  );

  const handleSerialToggle = (serialId: number) => {
    setSelectedIds(prev => {
      if (prev.includes(serialId)) {
        return prev.filter(id => id !== serialId);
      } else if (prev.length < requiredQuantity) {
        return [...prev, serialId];
      }
      return prev;
    });
  };

  const handleConfirm = () => {
    if (selectedIds.length === requiredQuantity) {
      onConfirm(selectedIds);
      onClose();
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl max-h-[80vh] overflow-y-auto">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Select Serials - {partNumber}</CardTitle>
            <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
          </CardHeader>
          <CardContent>
            {error && (
              <div className="mb-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>
            )}

            <div className="mb-4">
              <Label htmlFor="search">Search Serials</Label>
              <Input
                id="search"
                placeholder="Filter by serial number"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="mb-4 p-3 bg-muted/50 rounded-lg">
              <div className="text-sm">
                <strong>Required:</strong> {requiredQuantity} serial{requiredQuantity !== 1 ? 's' : ''}
              </div>
              <div className="text-sm">
                <strong>Selected:</strong> {selectedIds.length} serial{selectedIds.length !== 1 ? 's' : ''}
              </div>
            </div>

            {loading ? (
              <div className="py-8 text-center text-muted-foreground">Loading serials...</div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {filteredSerials.length ? (
                  filteredSerials.map((serial) => (
                    <div key={serial.serial_id} className="flex items-center space-x-2 p-2 border rounded">
                      <Checkbox
                        id={`serial-${serial.serial_id}`}
                        checked={selectedIds.includes(serial.serial_id)}
                        onCheckedChange={() => handleSerialToggle(serial.serial_id)}
                        disabled={!selectedIds.includes(serial.serial_id) && selectedIds.length >= requiredQuantity}
                      />
                      <Label htmlFor={`serial-${serial.serial_id}`} className="flex-1 cursor-pointer">
                        {serial.serial_number}
                      </Label>
                    </div>
                  ))
                ) : (
                  <div className="py-8 text-center text-muted-foreground">
                    {search ? "No serials match your search." : "No available serials found."}
                  </div>
                )}
              </div>
            )}

            <div className="mt-6 flex items-center justify-end gap-2">
              <Button variant="outline" onClick={onClose}>Cancel</Button>
              <Button 
                onClick={handleConfirm}
                disabled={selectedIds.length !== requiredQuantity}
              >
                Confirm Selection ({selectedIds.length}/{requiredQuantity})
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default SerialSelectionModal;
