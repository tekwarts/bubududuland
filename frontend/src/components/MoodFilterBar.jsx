import { ArrowUpDown, Heart, Search, X } from "lucide-react";
import { useLocale } from "../context/LocaleContext";
import { PARK_ZONES } from "../data/parkZones";

const LANDS = ["All", ...PARK_ZONES.map((z) => z.land)];
const MOODS = ["All", "Cozy", "Playful", "Adventure", "Sweet", "Breezy"];

export default function MoodFilterBar({
  categories,
  selectedCategory,
  onSelectCategory,
  selectedLand,
  onSelectLand,
  selectedMood,
  onSelectMood,
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
  savedOnly,
  onToggleSavedOnly,
  savedCount,
  onResetAll,
}) {
  const { t, landName, moodName, categoryName } = useLocale();
  const hasActiveFilters =
    selectedLand !== "All" ||
    selectedMood !== "All" ||
    selectedCategory !== "All" ||
    Boolean(searchQuery.trim()) ||
    savedOnly ||
    sortBy !== "featured";

  return (
    <div className="filter-controls">
      <div className="filter-row">
        <div className="pill-group">
          <span className="filter-label">{t("filter.land")}</span>
          {LANDS.map((land) => (
            <button
              key={land}
              type="button"
              aria-pressed={selectedLand === land}
              className={`pill-btn ${selectedLand === land ? "active" : ""}`}
              onClick={() => onSelectLand(land)}
            >
              {land === "All" ? t("filter.allLands") : landName(land)}
            </button>
          ))}
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
          <div className="search-box">
            <Search size={16} color="#7a5c4b" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t("filter.search")}
              aria-label={t("filter.searchAria")}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                style={{ border: "none", background: "transparent", padding: 0, display: "flex" }}
                aria-label={t("filter.clearSearch")}
              >
                <X size={15} color="#7a5c4b" />
              </button>
            )}
          </div>

          <label className="sort-box">
            <ArrowUpDown size={14} color="#7a5c4b" />
            <select value={sortBy} onChange={(e) => onSortChange(e.target.value)}>
              <option value="featured">{t("filter.sortFeatured")}</option>
              <option value="rating">{t("filter.sortRated")}</option>
              <option value="price_asc">{t("filter.priceAsc")}</option>
              <option value="price_desc">{t("filter.priceDesc")}</option>
            </select>
          </label>
        </div>
      </div>

      <div className="filter-row">
        <div className="pill-group">
          <span className="filter-label">{t("filter.mood")}</span>
          {MOODS.map((mood) => (
            <button
              key={mood}
              type="button"
              aria-pressed={selectedMood === mood}
              className={`pill-btn ${selectedMood === mood ? "active" : ""}`}
              onClick={() => onSelectMood(mood)}
            >
              {mood === "All" ? t("filter.allMoods") : moodName(mood)}
            </button>
          ))}
        </div>

        <div className="pill-group">
          <button
            type="button"
            aria-pressed={savedOnly}
            className={`pill-btn ${savedOnly ? "active" : ""}`}
            onClick={onToggleSavedOnly}
            style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <Heart size={14} fill={savedOnly ? "currentColor" : "none"} />
            <span>{t("filter.saved", { count: savedCount })}</span>
          </button>

          {hasActiveFilters && (
            <button type="button" className="clear-filters-btn" onClick={onResetAll}>
              {t("filter.clear")}
            </button>
          )}
        </div>
      </div>

      <div className="pill-group">
        <span className="filter-label">{t("filter.type")}</span>
        {["All", ...categories].map((cat) => (
          <button
            key={cat}
            type="button"
            aria-pressed={selectedCategory === cat}
            className={`pill-btn ${selectedCategory === cat ? "active" : ""}`}
            onClick={() => onSelectCategory(cat)}
          >
            {cat === "All" ? t("filter.all") : categoryName(cat)}
          </button>
        ))}
      </div>
    </div>
  );
}
