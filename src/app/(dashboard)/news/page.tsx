"use client";

import { useMemo, useState, useEffect } from "react";
import FeaturedArticle from "@/components/news/FeaturedArticle";
import NewsCard from "@/components/news/NewsCard";
import CategoryFilter from "@/components/news/CategoryFilter";
import SearchInput from "@/components/ui/SearchInput";
import EmptyState from "@/components/ui/EmptyState";
import Skeleton from "@/components/ui/Skeleton";
import Card from "@/components/ui/Card";
import DataSourceBadge from "@/components/ui/DataSourceBadge";
import PageHeader from "@/components/ui/PageHeader";
import { useNews } from "@/hooks/useNews";

const PAGE_LIMIT = 30;

export default function NewsPage() {
  const { articles, meta, isLoading } = useNews({ limit: PAGE_LIMIT });
  const [category, setCategory] = useState("All");
  const [rawSearch, setRawSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(rawSearch), 200);
    return () => clearTimeout(timer);
  }, [rawSearch]);

  const categories = useMemo(() => {
    const available = new Set(articles.map((article) => article.category).filter(Boolean));
    return ["All", ...Array.from(available).sort()];
  }, [articles]);

  const filtered = useMemo(() => {
    const query = debouncedSearch.trim().toLowerCase();
    return articles.filter((article) => {
      const matchesCategory = category === "All" || article.category === category;
      const matchesSearch =
        !query ||
        article.title.toLowerCase().includes(query) ||
        article.description.toLowerCase().includes(query) ||
        article.source.toLowerCase().includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [articles, category, debouncedSearch]);

  const showFeatured =
    !isLoading && category === "All" && !debouncedSearch && filtered.length > 0;
  const featured = showFeatured ? filtered[0] : null;
  const gridArticles = showFeatured ? filtered.slice(1) : filtered;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Discover"
        title="News"
        description="Stay informed with the latest cryptocurrency and digital-asset coverage."
        actions={
          <>
            <DataSourceBadge source={meta?.source} fetchedAt={meta?.fetchedAt} />
            <SearchInput
              value={rawSearch}
              onChange={setRawSearch}
              placeholder="Search news…"
              className="w-full sm:w-64"
            />
          </>
        }
      />

      {isLoading && (
        <>
          <Card><Skeleton className="h-48 w-full" /></Card>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((index) => (
              <Card key={index}>
                <Skeleton className="mb-4 h-32 w-full" />
                <Skeleton className="mb-2 h-4 w-2/3" />
                <Skeleton className="mb-2 h-3 w-full" />
                <Skeleton className="h-3 w-1/2" />
              </Card>
            ))}
          </div>
        </>
      )}

      {!isLoading && (
        <>
          {featured && <FeaturedArticle article={featured} />}
          <CategoryFilter categories={categories} active={category} onChange={setCategory} />
          {gridArticles.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {gridArticles.map((article) => (
                <NewsCard key={article.id} article={article} />
              ))}
            </div>
          ) : (
            <EmptyState
              icon="📰"
              title="No articles found"
              description="Try adjusting your category filter or search query."
            />
          )}
        </>
      )}
    </div>
  );
}
