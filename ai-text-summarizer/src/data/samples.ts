export interface SampleDocument {
  id: string;
  label: string;
  description: string;
  text: string;
}

export const SAMPLE_DOCUMENTS: SampleDocument[] = [
  {
    id: "nlp",
    label: "NLP Overview",
    description: "Standard multi-paragraph article (~190 words)",
    text: `Natural Language Processing (NLP) sits at the intersection of computer science, linguistics, and artificial intelligence. Its primary goal is to enable software systems to interpret, analyze, and generate human language in ways that are practical and accurate. Early NLP pipelines relied heavily on handwritten grammar rules and dictionary lookups, which struggled with ambiguity, idioms, and regional phrasing.

Modern NLP shifted decisively toward statistical learning and neural networks. With the introduction of the transformer architecture in 2017, models learned to process entire passages simultaneously using self-attention mechanisms rather than reading word by word. This breakthrough dramatically improved machine translation, question answering, sentiment analysis, and automated text summarization.

Automated summarization plays a growing role across education, healthcare, and legal research. By compressing dense reports into focused summaries, it helps readers locate central arguments and supporting evidence faster. However, responsible deployment still requires human review, since abstractive models can occasionally introduce subtle paraphrasing inaccuracies when source documents contain ambiguous terminology or conflicting statements. Combining extractive baselines with transparent word-reduction metrics provides a practical way to verify whether essential facts remain intact.`,
  },
  {
    id: "long",
    label: "Long Report (Chunked)",
    description: "Multi-section text (~1,080 words) triggering hierarchical chunking",
    text: `Executive Overview on Sustainable Urban Water Management. Cities across the globe face rising infrastructure pressure from population growth, aging pipelines, and increasingly erratic rainfall patterns. Municipal utilities that once relied solely on centralized reservoirs and storm sewers are now adopting integrated water strategies that combine physical engineering, environmental planning, and continuous digital monitoring.

Section 1: Leakage Detection and Aging Pipes. In many metropolitan areas, between fifteen and thirty percent of treated drinking water is lost before reaching households due to underground pipe fractures and faulty valves. Deploying acoustic pressure sensors along primary distribution mains allows engineering teams to pinpoint small leaks weeks before they escalate into disruptive road collapses. Predictive maintenance schedules prioritize replacements based on soil corrosiveness, pipe material age, and historical repair frequency, reducing both water waste and emergency capital expenditure.

Section 2: Stormwater Capture and Green Infrastructure. Heavy downpours increasingly overwhelm legacy concrete storm drains designed for twentieth-century rainfall averages. To reduce flash flooding, urban planners are retrofitting streets with permeable pavements, bioswales, and terraced rain gardens that slow surface runoff and allow water to filter naturally back into aquifers. These green corridors deliver secondary civic benefits as well: tree canopies lower summer street temperatures, planted medians absorb particulate air pollution, and neighborhood parks gain year-round ecological resilience during dry spells.

Section 3: Wastewater Recycling and Non-Potable Reuse. Rather than discharging treated effluent directly into rivers or coastal bays, advanced utilities are investing in dual-pipe networks that redirect reclaimed water to industrial cooling towers, municipal landscaping, and agricultural irrigation. Membrane filtration and ultraviolet disinfection processes ensure that recycled water meets strict regional safety benchmarks. By offsetting freshwater withdrawals for non-drinking tasks, cities extend the reliability of upstream reservoirs during multi-year droughts.

Section 4: Smart Metering and Household Conservation. Digital water meters provide households and commercial buildings with near-real-time usage breakdowns instead of delayed quarterly bills. When residents receive automated alerts about unusual overnight flow rates, they often discover silent toilet leaks or faulty irrigation timers within hours. Tiered pricing structures pair gracefully with public education programs, encouraging conservation during peak dry months while protecting baseline affordability for low-income households.

Section 5: Groundwater Recharge and Aquifer Protection. Underground aquifers act as natural savings accounts during periods of scarce rainfall, yet paved urban surfaces prevent rainwater from replenishing them. Managed aquifer recharge projects redirect surplus seasonal river flows into engineered infiltration basins where silt settles and clean water percolates downward. Strict land-use zoning around recharge zones keeps industrial solvents, road salts, and agricultural nitrates from contaminating long-term subterranean supplies.

Section 6: Community Governance and Equity. Technical upgrades alone rarely succeed without public trust and transparent financing. Low-income neighborhoods frequently inherit the oldest service lines and fewest shaded public spaces, making equitable investment criteria indispensable. Cities that publish open water-quality dashboards, host bilingual budget workshops, and offer installation rebates for efficient fixtures achieve higher long-term adoption rates and stronger civic backing for multi-decade utility bonds.

Section 7: Financing Long-Term Adaptation. Replacing underground infrastructure is capital-intensive and unfolds across electoral cycles. Progressive municipalities blend low-interest green bonds, federal resilience grants, and predictable user-fee adjustments to stabilize cash flow without sudden rate shocks. Standardized asset audits allow lenders to verify projected water savings and avoided flood damages, unlocking lower borrowing costs and accelerating project timelines across vulnerable coastal and inland basins.

Section 8: Climate Modeling and Scenario Planning. Historically, engineers calibrated reservoirs and floodwalls using stationary weather records from the past fifty years. Today, non-stationary climate projections indicate sharper swings between prolonged heatwaves and intense cloudbursts. Forward-looking utilities run ensemble stress tests across optimistic and severe climate scenarios to ensure treatment plants, pump stations, and backup power generators remain operational under extreme stress. Modular designs allow capacity to expand incrementally as real-world data matures.

Section 9: Workforce Development and Inter-Agency Coordination. Managing integrated water systems requires closer collaboration between civil engineers, ecologists, data analysts, and emergency response coordinators. Apprenticeship pipelines and cross-training certificates equip veteran utility operators to interpret sensor anomalies while preserving irreplaceable field expertise. Shared regional agreements help neighboring towns pool emergency tanker fleets and harmonize drought triggers before shortages disrupt hospitals, schools, and local businesses.

Section 10: Key Implementation Takeaways. Successful urban water transitions balance immediate reliability repairs with durable long-term adaptation. Cities that combine acoustic leak monitoring, permeable green streets, reclaimed non-potable water, smart household metering, and transparent community governance consistently lower per-capita demand while strengthening resilience against floods and prolonged drought.`,
  },
  {
    id: "repetitive",
    label: "Repetitive Text",
    description: "Tests duplicate detection and non-redundant summarization",
    text: `Renewable energy reduces greenhouse gas emissions across modern electricity grids. Renewable energy reduces greenhouse gas emissions across modern electricity grids. Renewable energy reduces greenhouse gas emissions across modern electricity grids. Solar panels and wind turbines generate electricity with minimal operational carbon output. Solar panels and wind turbines generate electricity with minimal operational carbon output. Grid-scale battery storage stabilizes electricity supply when sunlight or wind levels fluctuate throughout the day. Modernizing transmission lines connects remote renewable generation sites with urban demand centers efficiently.`,
  },
];
