"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";

type ItemGroup = {
  item_group_id: number;
  name: string;
  is_default?: boolean | null;
};

export default function ItemGroupsPage() {
  const [itemGroups, setItemGroups] = useState<ItemGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchItemGroups = async () => {
    try {
      setLoading(true);
      setError(null);
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("item_groups")
        .select("item_group_id, name, is_default")
        .order("name", { ascending: true });
      
      if (error) throw error;
      setItemGroups(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load item groups");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItemGroups();
  }, []);

  const handleToggleDefaultItemGroup = async (group: ItemGroup) => {
    try {
      const supabase = await createClient();
      const newDefaultValue = !group.is_default;

      // If setting this group as default, first unset all other default groups
      if (newDefaultValue) {
        const { error: unsetError } = await supabase
          .from("item_groups")
          .update({ is_default: false })
          .neq("item_group_id", group.item_group_id);
        
        if (unsetError) {
          console.error("Failed to unset other default item groups", unsetError);
          toast.error("Failed to update default item group");
          return;
        }
      }

      // Update the selected group's default status
      const { error } = await supabase
        .from("item_groups")
        .update({ is_default: newDefaultValue })
        .eq("item_group_id", group.item_group_id);

      if (error) {
        console.error("Failed to update default item group", error);
        toast.error(error.message || "Failed to update default item group");
        return;
      }

      await fetchItemGroups();
      toast.success(newDefaultValue ? "Item group set as default" : "Item group unset as default");
    } catch (e) {
      console.error("Unexpected error updating default item group", e);
      toast.error("Unexpected error updating default item group");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Item Groups</h1>
        <p className="text-muted-foreground">
          Manage item groups and set default group
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Item Group Management</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="view" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="view">View Item Groups</TabsTrigger>
              <TabsTrigger value="manage">Manage Item Groups</TabsTrigger>
            </TabsList>

            <TabsContent value="view" className="mt-6">
              {error ? (
                <div className="rounded-md border p-4 text-sm text-red-600 border-red-200 bg-red-50">{error}</div>
              ) : loading ? (
                <div className="py-8 text-sm text-muted-foreground text-center">Loading item groups...</div>
              ) : (
                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Item Group ID</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Default</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {itemGroups.map((g) => (
                        <TableRow key={g.item_group_id}>
                          <TableCell className="font-medium">{g.item_group_id}</TableCell>
                          <TableCell>{g.name}</TableCell>
                          <TableCell>
                            {g.is_default ? (
                              <span className="inline-flex items-center rounded px-2 py-1 text-xs font-medium bg-blue-100 text-blue-800">
                                Default
                              </span>
                            ) : (
                              <span className="text-sm text-muted-foreground">—</span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                      {!itemGroups.length && (
                        <TableRow>
                          <TableCell colSpan={3} className="h-24 text-center text-sm text-muted-foreground">
                            No item groups found.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </TabsContent>

            <TabsContent value="manage" className="mt-6">
              {error ? (
                <div className="rounded-md border p-4 text-sm text-red-600 border-red-200 bg-red-50">{error}</div>
              ) : loading ? (
                <div className="py-8 text-sm text-muted-foreground text-center">Loading item groups...</div>
              ) : (
                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Item Group ID</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Default</TableHead>
                        <TableHead className="w-[180px]">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {itemGroups.map((g) => (
                        <TableRow key={g.item_group_id}>
                          <TableCell className="font-medium">{g.item_group_id}</TableCell>
                          <TableCell>{g.name}</TableCell>
                          <TableCell>
                            {g.is_default ? (
                              <span className="inline-flex items-center rounded px-2 py-1 text-xs font-medium bg-blue-100 text-blue-800">
                                Default
                              </span>
                            ) : (
                              <span className="text-sm text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Button
                              variant={g.is_default ? "default" : "outline"}
                              size="sm"
                              onClick={() => handleToggleDefaultItemGroup(g)}
                            >
                              {g.is_default ? "Unset Default" : "Set Default"}
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                      {!itemGroups.length && (
                        <TableRow>
                          <TableCell colSpan={4} className="h-24 text-center text-sm text-muted-foreground">
                            No item groups found.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}

