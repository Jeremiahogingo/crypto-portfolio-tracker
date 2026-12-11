"use client";

import { useState } from "react";
import { Plus, Star } from "lucide-react";
import Card from "@/components/ui/Card";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import Skeleton from "@/components/ui/Skeleton";
import DataSourceBadge from "@/components/ui/DataSourceBadge";
import PageHeader from "@/components/ui/PageHeader";
import CoinCard from "@/components/cards/CoinCard";
import AddWatchlistCoinModal from "./AddWatchlistCoinModal";
import { useMarkets } from "@/hooks/useMarkets";
import { removeFromWatchlist } from "@/lib/actions/watchlist";

interface WatchlistViewProps {
  initialCoinIds: string[];
}

export default function WatchlistView({ initialCoinIds }: WatchlistViewProps) {
  const [addOpen, setAddOpen] = useState(false);

  const { coins, meta, isLoading } = useMarkets(
    {
      ids: initialCoinIds,
      per_page: Math.max(initialCoinIds.length, 1),
      sparkline: true,
    },
    {
      enabled: initialCoinIds.length > 0,
      refetchInterval: 60_000,
      keepPreviousData: false,
    },
  );

  const orderedCoins = initialCoinIds
    .map((id) => coins.find((coin) => coin.id === id))
    .filter((coin): coin is NonNullable<typeof coin> => Boolean(coin));

  const handleRemove = (coinId: string) => {
    const formData = new FormData();
    formData.set("coinId", coinId);
    void removeFromWatchlist(formData);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Track"
        title="Watchlist"
        description="Keep the assets you care about close and follow their latest market movement."
        actions={
          <>
            <DataSourceBadge source={meta?.source} fetchedAt={meta?.fetchedAt} />
            <Button variant="primary" onClick={() => setAddOpen(true)}>
              <Plus size={15} /> Add coin
            </Button>
          </>
        }
      />

      {initialCoinIds.length === 0 ? (
        <EmptyState
          icon={<Star size={21} strokeWidth={1.8} aria-hidden="true" />}
          title="Your watchlist is empty"
          description="Add coins you want to keep an eye on. Prices update live."
          actionLabel="Add your first coin"
          onAction={() => setAddOpen(true)}
        />
      ) : isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {initialCoinIds.map((id) => (
            <Card key={id} className="min-h-[248px]">
              <div className="mb-4 flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-full" />
                <div className="flex-1">
                  <Skeleton className="mb-1 h-4 w-20" />
                  <Skeleton className="h-3 w-12" />
                </div>
              </div>
              <Skeleton className="mb-2 h-7 w-28" />
              <Skeleton className="h-4 w-16" />
              <div className="mt-5 border-t border-border/70 pt-3">
                <Skeleton className="mb-2 h-2 w-16" />
                <Skeleton className="h-[68px] w-full" />
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {orderedCoins.map((coin) => (
            <CoinCard
              key={coin.id}
              coin={coin}
              marketSource={meta?.source}
              onRemove={handleRemove}
            />
          ))}
        </div>
      )}

      <AddWatchlistCoinModal
        isOpen={addOpen}
        existingCoinIds={initialCoinIds}
        onClose={() => setAddOpen(false)}
      />
    </div>
  );
}
