-- Land area of each lot (m², Indonesian decimal comma) from "Luasan Kavling Sultana.xlsx"; filled at start-up from lib/unit-plan.js.
ALTER TABLE units ADD COLUMN luas_tanah TEXT;
