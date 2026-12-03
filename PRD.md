# PRD: Local Opportunity Finder

## India — Multi-City MVP

**Project type:** Local market research and business opportunity discovery platform
**Initial release:** 5–6 major Indian cities
**Primary stack:** Next.js, TypeScript, Supabase, PostGIS, Inngest
**Data processing:** JavaScript/TypeScript + DuckDB Node.js
**Business data:** Overture Maps + OpenStreetMap
**Maps:** MapLibre GL JS
**Charts:** Apache ECharts
**AI:** Gemini API (optional)

---

# 1. Product Overview

## 1.1 Product vision

Build a web application that helps aspiring entrepreneurs understand a local market before starting a business.

Users should be able to select a business category, choose an Indian city, select a neighbourhood or map location, and specify a search radius.

The platform analyses the surrounding business ecosystem and presents useful information about:

- Existing competitors.
- Direct and indirect competition.
- Complementary businesses.
- Business density.
- Nearby demand indicators.
- Potentially underserved business categories.
- Differences between neighbourhoods.
- Evidence-backed local market observations.

**Product positioning:**

"Understand your local market before you invest."

The application is a local market research and competitor-discovery tool. It must not claim to predict whether a business will succeed.

## 1.2 Problem statement

People considering starting a local business often rely on informal research:

- Looking around the neighbourhood.
- Searching Google Maps.
- Asking local shop owners.
- Comparing nearby businesses manually.
- Making assumptions about local demand.

This process is time-consuming and does not provide a structured view of the competitive landscape.

The product should make this research easier by combining openly available geographic and business-location datasets with spatial analysis and visualizations.

## 1.3 Target users

- People planning to start a small business.
- Existing small-business owners considering a new location.
- Entrepreneurs comparing neighbourhoods.
- People researching local business competition.
- Consultants helping clients evaluate business locations.

---

# 2. MVP Scope and Geographic Coverage

## 2.1 Initial launch cities

The first release should support approximately six major Indian cities:

1. Delhi NCR
2. Mumbai
3. Bengaluru
4. Pune
5. Hyderabad
6. Chennai

City boundaries and coverage areas must be configurable.

Do not hardcode city-specific logic throughout the application.

Create a city configuration and coverage system so more cities can be added later without rewriting the analysis engine.

## 2.2 Geographic selection

Users should be able to:

1. Select a city.
2. Search for a neighbourhood or locality.
3. Select a location on an interactive map.
4. Choose a search radius.

Initial radius options:

- 500 metres
- 1 kilometre
- 2 kilometres

Use a selected map coordinate as the centre of the analysis.

Avoid making official ward or neighbourhood boundaries a requirement for the MVP.

The analysis should work using a geographic point and radius.

## 2.3 Data coverage philosophy

The first release should focus on the six selected cities rather than downloading and processing all of India.

Download or query only the geographic data required for these cities.

The ingestion pipeline must be reusable so that additional cities can be added later.

Data availability will differ by city, neighbourhood and business category.

The application must:

- Track the number of records available for each category and area.
- Track the source and date of the imported data.
- Show data coverage limitations.
- Avoid presenting incomplete data as a complete list of businesses.
- Allow an area to be analysed when sufficient data exists, even if some records or categories are missing.

---

# 3. Supported Business Categories

The MVP must use a fixed list of supported business categories.

Do not implement unrestricted custom business categories in the first release.

The initial nine categories are:

1. Kirana / Grocery Store
2. Stationery / Bookshop / Printing
3. Salon / Barber / Personal Care
4. Gym / Fitness Centre
5. Coaching / Tuition Centre
6. Café / Restaurant / Bakery
7. Pharmacy / Medical Store
8. Clothing / Footwear Store
9. Clinic / Diagnostic Centre

Each category must have configurable relationships with other business categories.

## 3.1 Category relationship types

Each category can define:

- Direct competitors
- Indirect competitors
- Complementary businesses
- Demand indicators

These relationships must be stored in database configuration rather than scattered hardcoded conditions.

## 3.2 Initial category relationship examples

### Kirana / Grocery Store

Direct:

- Kirana stores
- General stores
- Grocery stores
- Supermarkets

Indirect:

- Convenience stores
- Mini marts

Complementary:

- Dairy shops
- Bakeries
- Vegetable shops

Demand indicators:

- Residential clusters
- Housing societies
- Nearby schools and offices

### Stationery / Bookshop / Printing

Direct:

- Stationery shops
- Bookshops
- Office supply shops

Indirect:

- Printing shops
- Photocopy centres

Complementary:

- Schools
- Colleges
- Coaching centres
- Libraries

Demand indicators:

- Educational institutions
- Student accommodation
- Office clusters

### Salon / Barber / Personal Care

Direct:

- Salons
- Barber shops
- Hair salons

Indirect:

- Beauty studios
- Spas

Complementary:

- Cosmetics shops
- Fashion stores

Demand indicators:

- Residential areas
- Offices
- Shopping streets

### Gym / Fitness Centre

Direct:

- Gyms
- Fitness centres
- Strength training centres

Indirect:

- Yoga studios
- Pilates studios
- Sports centres

Complementary:

- Physiotherapy clinics
- Sports nutrition stores
- Sportswear shops

Demand indicators:

- Residential clusters
- Offices
- Educational institutions

### Coaching / Tuition Centre

Direct:

- Coaching centres
- Tuition centres
- Test preparation institutes

Complementary:

- Schools
- Colleges
- Hostels
- Libraries
- Stationery shops

Demand indicators:

- Educational institution clusters
- Student accommodation

### Café / Restaurant / Bakery

Direct:

- Cafés
- Restaurants
- Bakeries

Indirect:

- Fast-food outlets
- Tea shops
- Dessert shops

Complementary:

- Offices
- Colleges
- Entertainment locations
- Shopping areas

Demand indicators:

- Commercial streets
- Office clusters
- Educational institutions

### Pharmacy / Medical Store

Direct:

- Pharmacies
- Medical stores
- Chemists

Complementary:

- Clinics
- Hospitals
- Diagnostic centres

Demand indicators:

- Residential clusters
- Hospitals
- Clinics

### Clothing / Footwear Store

Direct:

- Clothing stores
- Boutiques
- Footwear stores

Complementary:

- Tailoring shops
- Accessories stores
- Shopping centres

Demand indicators:

- Shopping streets
- Residential clusters
- Commercial areas

### Clinic / Diagnostic Centre

Direct:

- Clinics
- Diagnostic centres
- Specialty healthcare providers

Complementary:

- Pharmacies
- Hospitals
- Medical stores

Demand indicators:

- Residential clusters
- Hospitals
- Nearby healthcare facilities

These mappings are initial configurations. They should be editable without changing application logic.

---

# 4. Core Product Features

## 4.1 Business and location selection

The user selects:

- City
- Business category
- Neighbourhood or map location
- Search radius

The application should validate whether the selected city and area have sufficient data for analysis.

## 4.2 Local business discovery

Display businesses within the selected radius.

For each business, show available information:

- Business name
- Business category
- Address or locality
- Distance from selected location
- Website, if available
- Phone number, if available
- Data source
- Last imported or updated date

Business information must only be displayed when supported by the underlying dataset.

## 4.3 Competitor analysis

Calculate and display:

- Direct competitor count.
- Indirect competitor count.
- Complementary business count.
- Total mapped businesses in the selected area.
- Business density.
- Competitor distribution.
- Distance to nearby competitors.

Allow users to filter the map and business list by competitor relationship.

Do not assume that all businesses in a broad category are direct competitors.

Use the category relationship configuration.

## 4.4 Interactive map

Use MapLibre GL JS.

The map should support:

- Business markers.
- Different marker styles for business relationship types.
- Marker clustering.
- Selected location marker.
- Search radius visualization.
- Zoom and pan.
- Business details when a marker is selected.

Avoid rendering thousands of individual markers simultaneously.

Use clustering and geographic filtering.

## 4.5 Market distribution and visualizations

Use Apache ECharts.

Display:

- Direct vs indirect competitor distribution.
- Business category breakdown.
- Competitor counts.
- Business density.
- Complementary business distribution.
- Distance-based distribution where meaningful.

Charts must use actual calculated metrics.

Do not generate fabricated values.

## 4.6 Nearby demand indicators

Show nearby places that could indicate the presence of potential customers or relevant activity.

Examples:

- Schools
- Colleges
- Offices
- Hospitals
- Residential areas
- Shopping locations
- Hostels
- Educational institutions

Demand indicators must be relevant to the selected business category.

Do not claim that the number of nearby schools or offices directly represents actual customer demand.

## 4.7 Opportunity observations

The application should identify patterns that may be useful for the user.

Examples:

- A particular category has fewer mapped businesses than another compared area.
- Several complementary businesses are clustered around a location.
- A neighbourhood has many mapped competitors within a small radius.
- A nearby educational cluster may be relevant to stationery or coaching businesses.

Every insight must distinguish between:

1. Observed facts.
2. Inferred patterns.
3. Hypotheses that require local validation.

Never claim that low competition automatically means high demand or a good business opportunity.

Do not generate a business-success score in the MVP.

## 4.8 Neighbourhood comparison

Allow users to compare up to three selected locations within a supported city.

Show comparable metrics:

- Direct competitors.
- Indirect competitors.
- Complementary businesses.
- Nearby demand indicators.
- Business category distribution.
- Data coverage quality.

Use the same business category and comparable search radius for fair comparisons.

## 4.9 Downloadable market research report

Generate a PDF report containing:

- Selected business category.
- Selected city and location.
- Search radius.
- Analysis date.
- Competitor summary.
- Nearby businesses.
- Category distribution.
- Demand indicators.
- Opportunity observations.
- Neighbourhood comparisons, if available.
- Data sources.
- Data freshness.
- Data coverage limitations.

The report must clearly distinguish facts from hypotheses.

---

# 5. Data Sources

The MVP should primarily use freely available geographic datasets.

## 5.1 Overture Maps

Use Overture Maps Places as the primary business and point-of-interest dataset.

Official documentation:
[https://docs.overturemaps.org/guides/places/](https://docs.overturemaps.org/guides/places/)

Data format:

- GeoParquet

Useful attributes may include:

- Place identifiers
- Names
- Categories
- Geographic coordinates
- Addresses
- Websites
- Phone numbers
- Other available properties

Important considerations:

- Overture has global coverage, but completeness varies.
- Its Places dataset can contain duplicate records and incomplete properties.
- Apply data quality filtering.
- Preserve original identifiers and source metadata.
- Do not assume every record represents an active business.

Only retrieve the geographic data needed for the six supported launch cities.

Use release discovery rather than permanently hardcoding a dataset release date.

## 5.2 OpenStreetMap

Use OpenStreetMap as a complementary source.

Official data:
[https://download.geofabrik.de/asia/india.html](https://download.geofabrik.de/asia/india.html)

Potential information:

- Shops
- Restaurants
- Healthcare facilities
- Schools
- Colleges
- Offices
- Other points of interest

For the MVP, investigate the most practical way to obtain relevant city-level data.

Do not rely on the public Nominatim service or public Overpass API for large-scale bulk ingestion.

Use suitable downloadable extracts or an appropriately licensed data provider.

## 5.3 Data licensing and attribution

Before using either source commercially:

- Preserve source provenance.
- Track source record identifiers.
- Record dataset release dates.
- Maintain attribution.
- Review Overture's source-specific licensing conditions.
- Review OpenStreetMap ODbL obligations.
- Do not assume that combining datasets removes their original licensing obligations.

Store source and licence metadata with imported records.

## 5.4 Avoid in the MVP

Do not build the core product around:

- Scraping Google Maps.
- Scraping Zomato.
- Scraping Swiggy.
- Scraping business reviews.
- Unofficial bulk extraction APIs.

Google Places may be considered as an optional future discovery source, but its data storage and reuse policies must be evaluated before integration.

---

# 6. JavaScript-First Data Processing Architecture

The developer is more comfortable with JavaScript and TypeScript than Python.

The MVP should therefore use a JavaScript-first approach.

Python is not a mandatory dependency.

## 6.1 Main processing package: DuckDB Node.js

Use the official Node.js DuckDB client:

Package:

`@duckdb/node-api`

Documentation:

[https://duckdb.org/docs/stable/clients/node_neo/overview](https://duckdb.org/docs/stable/clients/node_neo/overview)

DuckDB is an analytical query engine, not the application's primary database.

It can query large Parquet and GeoParquet datasets and select records based on geographic boundaries.

Use it to:

- Read Overture GeoParquet files.
- Filter records by geographic bounding boxes.
- Select required business attributes.
- Extract relevant business categories.
- Convert and normalize data.
- Prepare cleaned records for Supabase ingestion.

Example conceptual workflow:

1. Discover the latest Overture release.
2. Query the Places GeoParquet files.
3. Filter by the selected city or city bounding box.
4. Select the relevant business categories.
5. Extract names, identifiers, coordinates and available metadata.
6. Normalize category names.
7. Deduplicate records.
8. Import cleaned records into Supabase.

Do not download the entire global dataset.

Use remote Parquet querying and geographic filters wherever practical.

## 6.2 Important runtime separation

Do not execute large data-ingestion jobs inside Next.js API requests.

Use a separate Node.js ingestion worker or command-line script.

Suggested structure:

`apps/web`

- Next.js application
- User-facing APIs
- Dashboard and map

`apps/worker`

- Node.js data ingestion
- DuckDB queries
- Data normalization
- Deduplication
- Supabase bulk imports

The worker can be executed locally during development and deployed to a suitable Node.js worker environment later.

Use Inngest to coordinate scheduled or asynchronous workflows where appropriate.

Do not assume a normal Vercel serverless function is suitable for processing large source datasets.

## 6.3 JavaScript geospatial utilities

Use:

`@turf/turf`

Purpose:

- Geographic calculations.
- Distance calculations.
- Point-in-polygon operations.
- Bounding box utilities.
- GeoJSON manipulation.
- Radius and buffer calculations where appropriate.

Use PostGIS for the primary spatial database queries.

Do not unnecessarily duplicate complex spatial calculations in JavaScript when PostGIS already provides them.

## 6.4 OpenStreetMap processing

Investigate JavaScript-compatible options for processing OSM data.

Prefer:

- A suitable preprocessed city-level GeoJSON or GeoPackage extract.
- A Node.js ingestion script.
- Existing command-line extraction tools invoked from Node.js when necessary.

Avoid building a custom OSM PBF parser for the MVP.

If OSM processing becomes too difficult within the deadline, complete the first working ingestion pipeline with Overture Maps and add OSM as a second ingestion source.

## 6.5 Python policy

Python, GeoPandas and Pyrosm are optional alternatives.

Do not make them mandatory for the first release.

Only introduce Python if a specific data-processing task cannot be handled practically using the JavaScript-first architecture.

---

# 7. Technical Stack

## 7.1 Frontend and application backend

- Next.js App Router
- TypeScript
- React
- Tailwind CSS
- shadcn/ui
- React Hook Form
- Zod

Use Next.js Route Handlers for application APIs.

Use Server Components where suitable.

Keep map and chart components client-side.

## 7.2 Database

Supabase PostgreSQL.

Enable PostGIS for spatial queries.

Use:

- PostgreSQL
- PostGIS
- Supabase Auth if accounts are required
- Supabase Storage for PDF reports

Use geographic point columns and spatial indexes for business locations.

## 7.3 Background jobs

Use Inngest.

Suitable tasks:

- Analysis job orchestration.
- PDF generation.
- Scheduled dataset refresh coordination.
- Background processing status.
- Retry handling.

Large bulk source ingestion should remain a separate worker process rather than being forced into a single Inngest function.

## 7.4 Maps

Package:

`maplibre-gl`

Use for:

- Interactive maps.
- Business markers.
- Clustering.
- Radius visualization.
- Map-based location selection.

## 7.5 Charts

Packages:

- `echarts`
- `echarts-for-react`

Use for competitor distribution, category breakdown and comparisons.

## 7.6 Optional AI

Use Gemini API only where useful.

Possible applications:

- Explaining calculated metrics in plain language.
- Turning structured observations into readable report summaries.
- Explaining why a nearby category may be relevant.

AI must never invent competitor counts, business details, distances, demand values or market metrics.

All numerical analysis must be calculated by deterministic code and database queries.

---

# 8. Database Design

Use Supabase PostgreSQL with PostGIS.

Create the following core tables.

## 8.1 cities

Fields:

- id
- name
- state
- country
- slug
- boundary or bounding box
- coverage_status
- last_data_refresh
- created_at
- updated_at

Initial records should represent the six launch cities.

## 8.2 business_categories

Fields:

- id
- name
- slug
- description
- is_enabled
- created_at

Insert the nine supported business categories.

## 8.3 category_relationships

Fields:

- id
- business_category_id
- related_category
- relationship_type
- created_at

Relationship types:

- direct
- indirect
- complementary
- demand_indicator

This table drives category-specific analysis.

## 8.4 businesses

Fields:

- id
- name
- normalized_name
- primary_category
- raw_categories
- location
- address
- city_id
- website
- phone
- confidence
- verification_status
- last_seen_at
- created_at
- updated_at

Use a PostGIS geographic point for location.

## 8.5 source_records

Fields:

- id
- business_id
- source_name
- source_record_id
- raw_data
- source_url
- source_updated_at
- imported_at
- licence_metadata

This table maintains source provenance.

A single business may have multiple source records.

## 8.6 coverage_stats

Fields:

- id
- city_id
- business_category_id
- area_identifier
- total_records
- valid_records
- duplicate_records
- records_with_coordinates
- coverage_status
- dataset_release
- last_checked_at

Use this table to calculate and communicate data coverage.

## 8.7 analyses

Fields:

- id
- user_id, nullable if authentication is not yet implemented
- city_id
- business_category_id
- centre_point
- radius_metres
- parameters
- status
- created_at
- completed_at

Possible statuses:

- pending
- processing
- completed
- failed

## 8.8 analysis_metrics

Fields:

- id
- analysis_id
- metric_name
- metric_value
- metadata
- created_at

Store calculated metrics.

## 8.9 analysis_insights

Fields:

- id
- analysis_id
- title
- description
- insight_type
- evidence_status
- confidence
- supporting_metrics
- supporting_source_ids
- limitations
- created_at

Evidence status:

- observed_fact
- inferred_pattern
- hypothesis

## 8.10 neighbourhood_comparisons

Fields:

- id
- analysis_group_id
- city_id
- business_category_id
- location_parameters
- comparison_metrics
- created_at

The schema can be refined during implementation, but maintain separation between raw source records, normalized businesses and calculated analysis results.

---

# 9. Data Ingestion Workflow

Build ingestion as a repeatable process.

## Step 1: Dataset discovery

Identify the latest available Overture release.

Store its release identifier.

Do not hardcode a particular release date into the ingestion logic.

## Step 2: Geographic extraction

Use city boundaries or bounding boxes for the six launch cities.

Query only the relevant geographic portions of the Places dataset.

Avoid processing unrelated global records.

## Step 3: Category normalization

Map source categories to the nine internal business categories.

A source record may have a more specific category than the internal category.

Create a configurable category mapping layer.

Do not rely on simple name matching alone.

## Step 4: Data cleaning

Normalize:

- Business names.
- Category labels.
- Geographic coordinates.
- Addresses.
- Website formats.
- Phone numbers.

Discard records without usable geographic coordinates for spatial analysis.

Preserve the original source record.

## Step 5: Deduplication

Avoid counting the same physical business multiple times.

Use a combination of:

- Source identifiers.
- Geographic proximity.
- Normalized business names.
- Category similarity.
- Available address information.

Do not merge businesses solely because they have similar names.

Preserve all matching source records.

## Step 6: Supabase import

Import normalized businesses in batches.

Use bulk inserts or upserts.

Avoid inserting one record per HTTP request.

Create appropriate indexes.

## Step 7: Coverage calculation

Calculate coverage by:

- City.
- Category.
- Geographic area.
- Dataset release.

Expose these metrics to the application.

## Step 8: Refresh

For the MVP, data refresh can be manual or scheduled periodically.

Avoid implementing real-time updates.

Preserve dataset release and import history.

---

# 10. Market Analysis Logic

The application should perform deterministic analysis using Supabase and PostGIS.

## 10.1 Nearby business query

Input:

- Latitude
- Longitude
- Radius
- City
- Business category

Retrieve businesses within the selected geographic radius.

Use PostGIS spatial indexes and distance queries.

## 10.2 Competitor classification

Use category_relationships to classify retrieved businesses into:

- Direct competitors.
- Indirect competitors.
- Complementary businesses.
- Demand indicators.

## 10.3 Core metrics

Calculate:

- Total mapped businesses.
- Direct competitor count.
- Indirect competitor count.
- Complementary business count.
- Demand indicator counts.
- Business density.
- Distance to nearest direct competitor.
- Competitor distribution.

Only calculate metrics when the underlying data is sufficient.

## 10.4 Opportunity observations

Use transparent rules.

Example:

If a selected area has fewer mapped direct competitors than a comparable area, the system may report:

"This area has fewer mapped competitors than the comparison area."

It must not report:

"This area is guaranteed to be a profitable location."

Every observation must include supporting metrics and relevant limitations.

---

# 11. Application Pages and User Experience

## 11.1 Landing page

Explain the product simply.

Primary call to action:

"Explore a business location"

Show examples of supported business categories.

## 11.2 Analysis setup page

Inputs:

- City selector.
- Business category selector.
- Neighbourhood search.
- Map location selection.
- Search radius.

Provide a clear indication of available data coverage.

## 11.3 Analysis loading page

Show progress while the analysis is being generated.

The application should handle:

- Pending jobs.
- Processing jobs.
- Completed jobs.
- Failed jobs.

## 11.4 Analysis dashboard

Sections:

1. Location overview.
2. Competitor summary.
3. Interactive map.
4. Business list.
5. Category distribution.
6. Nearby demand indicators.
7. Opportunity observations.
8. Data coverage and limitations.

## 11.5 Comparison page

Allow comparison of up to three locations.

Keep the category and radius consistent.

## 11.6 PDF report

Provide a downloadable report generated from stored analysis results.

---

# 12. API Design

Use Next.js Route Handlers.

Suggested endpoints:

### Cities

`GET /api/cities`

Return supported cities and their coverage status.

### Categories

`GET /api/categories`

Return the nine supported categories.

### Location search

`GET /api/locations/search`

Search supported neighbourhoods or localities.

### Coverage

`GET /api/coverage`

Return available data coverage for a selected city, category and area.

### Start analysis

`POST /api/analyses`

Accept:

- City ID
- Category ID
- Latitude
- Longitude
- Radius

Create an analysis job.

### Analysis status

`GET /api/analyses/:id`

Return analysis status and results when completed.

### Business discovery

`GET /api/analyses/:id/businesses`

Return businesses included in an analysis.

### Analysis metrics

`GET /api/analyses/:id/metrics`

Return calculated metrics.

### Analysis insights

`GET /api/analyses/:id/insights`

Return evidence-backed observations.

### Neighbourhood comparison

`POST /api/comparisons`

Accept up to three locations and calculate comparable metrics.

### Report generation

`POST /api/analyses/:id/report`

Generate a downloadable PDF report.

Validate incoming requests using Zod.

Do not expose service-role credentials to the browser.

---

# 13. Four-Week Implementation Plan

The first release must be developed with a strict four-week scope.

## Week 1: Data feasibility and infrastructure

Goals:

- Set up Next.js and TypeScript.
- Set up Supabase.
- Enable PostGIS.
- Create database schema.
- Set up DuckDB Node.js.
- Inspect Overture Places data.
- Identify geographic extraction for the six cities.
- Build the first ingestion script.
- Map source categories to internal categories.
- Import an initial sample into Supabase.

Deliverable:

A database containing usable business-location records for the selected launch cities.

Do not attempt to perfect all source data in the first week.

## Week 2: Data processing and analysis engine

Goals:

- Complete normalization.
- Implement deduplication.
- Build category relationships.
- Create spatial queries.
- Implement competitor classification.
- Calculate competitor and complementary business metrics.
- Add demand indicator queries.
- Build coverage statistics.

Deliverable:

A working analysis API that returns calculated market metrics.

## Week 3: Frontend and visualization

Goals:

- Build landing page.
- Build city/category/location selection.
- Integrate MapLibre.
- Display business markers.
- Implement clustering.
- Build business list and filters.
- Add ECharts visualizations.
- Create analysis dashboard.
- Connect frontend to analysis APIs.

Deliverable:

A usable application where a user can select a location and explore the surrounding business landscape.

## Week 4: Insights, comparisons and deployment

Goals:

- Implement rule-based opportunity observations.
- Add neighbourhood comparison.
- Build PDF reports.
- Show data source and coverage limitations.
- Test all nine categories.
- Test the six cities.
- Fix important data quality issues.
- Deploy the application.

Deliverable:

A working first release that users can test.

If data quality is insufficient for a particular category or city, show limited coverage rather than inventing missing information.

---

# 14. Explicitly Out of Scope for MVP

Do not implement these features during the four-week development period:

- Unrestricted custom business categories.
- Nationwide coverage promises.
- Real-time business updates.
- Footfall or customer movement tracking.
- Business revenue predictions.
- Rent predictions.
- Business success probability.
- Investment recommendations.
- Customer demographics predictions.
- Social media monitoring.
- Google Maps review scraping.
- Zomato or Swiggy scraping.
- Complex AI agents.
- LangChain or LangGraph.
- Subscription and payment infrastructure.
- Complex admin dashboards.

Keep the architecture extensible, but do not build future features prematurely.

---

# 15. Quality and Reliability Requirements

The application must:

- Preserve original source identifiers.
- Track data source and release date.
- Avoid duplicate business counts where possible.
- Use spatial indexes.
- Paginate large business lists.
- Handle missing business attributes.
- Handle empty search results.
- Show data coverage limitations.
- Avoid fabricating missing information.
- Distinguish observations from hypotheses.
- Validate user input.
- Protect database credentials.
- Handle failed background jobs.
- Avoid running bulk processing inside user-facing HTTP requests.

---

# 16. MVP Acceptance Criteria

The MVP is considered ready when:

1. A user can select one of the six launch cities.
2. A user can select one of the nine supported business categories.
3. A user can select a location using neighbourhood search or a map.
4. A user can choose a radius of 500m, 1km or 2km.
5. The system can retrieve mapped businesses in that area.
6. Businesses can be classified into direct, indirect and complementary groups.
7. The application calculates competitor counts and other core metrics.
8. Nearby demand indicators can be displayed.
9. An interactive map displays the relevant businesses.
10. Charts display calculated metrics.
11. The system generates transparent, evidence-backed observations.
12. Users can compare up to three locations.
13. Users can generate a PDF report.
14. Data sources and coverage limitations are visible.
15. The application works without requiring Python as a mandatory runtime dependency.

---

# 17. Instructions for Claude Code

You are implementing this project from the PRD.

Before writing application code:

1. Inspect the repository.
2. Identify existing dependencies and project conventions.
3. Propose a folder structure.
4. Identify any technical risks to the four-week deadline.
5. Break the work into small implementation milestones.

## Development principles

- Use TypeScript throughout the Next.js application.
- Prefer JavaScript/TypeScript for data processing.
- Use `@duckdb/node-api` for DuckDB integration.
- Use `@turf/turf` for lightweight geospatial operations.
- Use Supabase PostgreSQL and PostGIS for persistent storage and spatial queries.
- Use Inngest for background orchestration.
- Keep large data ingestion separate from Next.js request handlers.
- Keep category mappings in database configuration.
- Keep city configuration data-driven.
- Use reusable components.
- Keep source provenance.
- Use deterministic calculations for numerical metrics.
- Do not use AI to fabricate analysis results.
- Do not add features outside MVP scope without approval.

## Important DuckDB implementation requirement

DuckDB is an ingestion and analytical processing tool, not a replacement for Supabase.

Use the Node.js client in a separate Node.js worker or script.

Check native runtime compatibility before deployment.

Do not import DuckDB into client-side React components or Edge Runtime code.

## Implementation order

Build in this order:

1. Repository setup and architecture.
2. Supabase schema and migrations.
3. City and category configuration.
4. DuckDB ingestion proof of concept.
5. Data normalization and deduplication.
6. Initial data import.
7. PostGIS queries.
8. Analysis API.
9. Map and dashboard.
10. Charts and insights.
11. Comparisons.
12. PDF generation.
13. Testing and deployment.

Do not start by building a polished frontend before confirming that the data pipeline can retrieve and import usable business records.

## First milestone

The first milestone is a small working data ingestion proof of concept.

It must:

1. Read a small geographic subset of Overture Places GeoParquet.
2. Extract business names, categories and coordinates.
3. Normalize the extracted records.
4. Insert them into a Supabase development database.
5. Run a PostGIS query to retrieve businesses within a selected radius.
6. Return the results in a simple JSON response.

Once this works, proceed with the remaining implementation.

**Primary constraint: deliver a usable MVP. Prioritize working data, correct spatial analysis and clear visualizations over unnecessary infrastructure or advanced AI features.**
