import pandas as pd
from pathlib import Path

# Define project paths
DATA_DIR = Path("data")
OUTPUT_DIR = DATA_DIR / "processed"

# Find all monthly CSV files
csv_files = sorted(DATA_DIR.glob("sales_*.csv"))

# Read and combine all files
dataframes = [pd.read_csv(file) for file in csv_files]
df = pd.concat(dataframes, ignore_index=True)

print("Original dataset shape:", df.shape)

# Remove completely empty rows
empty_rows = df.isna().all(axis=1).sum()
df = df.dropna(how="all")

print("Completely empty rows removed:", empty_rows)

# Remove exact duplicate rows
duplicates = df.duplicated().sum()
df = df.drop_duplicates()

print("Duplicate rows removed:", duplicates)
print("Dataset shape after removing empty rows and duplicates:", df.shape)

# Standardise date formats
raw_dates = df["date"].astype("string").str.strip()

# Create an empty date column
clean_dates = pd.Series(pd.NaT, index=df.index, dtype="datetime64[ns]")

# Identify each date format
iso_dates = raw_dates.str.match(r"^\d{4}-\d{2}-\d{2}$", na=False)
slash_dates = raw_dates.str.match(r"^\d{1,2}/\d{1,2}/\d{4}$", na=False)
text_dates = raw_dates.str.match(r"^\d{1,2} [A-Za-z]{3} \d{4}$", na=False)

# Parse each format separately
clean_dates.loc[iso_dates] = pd.to_datetime(
    raw_dates.loc[iso_dates],
    format="%Y-%m-%d",
    errors="coerce"
)

clean_dates.loc[slash_dates] = pd.to_datetime(
    raw_dates.loc[slash_dates],
    format="%d/%m/%Y",
    errors="coerce"
)

clean_dates.loc[text_dates] = pd.to_datetime(
    raw_dates.loc[text_dates],
    format="%d %b %Y",
    errors="coerce"
)

# Replace the original date column
df["date"] = clean_dates

print("\nDATE CLEANING RESULTS:")
print("Invalid or missing dates:", df["date"].isna().sum())
print("Date range:", df["date"].min(), "to", df["date"].max())


# Standardise city names

city_mapping = {
    "pune": "Pune",
    "puna": "Pune",
    "mumbai": "Mumbai",
    "bombay": "Mumbai",
    "bangalore": "Bengaluru",
    "bengaluru": "Bengaluru"
}

df["city"] = (
    df["city"]
    .str.strip()
    .str.lower()
    .map(city_mapping)
)

print("\nCITY CLEANING RESULTS:")
print("Unique cities:", sorted(df["city"].unique()))
print("Missing city values:", df["city"].isna().sum())



# Investigate missing revenue

missing_revenue = df["revenue"].isna()

print("\nMISSING REVENUE INVESTIGATION:")
print("Missing revenue records:", missing_revenue.sum())

# Check whether existing revenue matches the formula
valid_revenue = df["revenue"].notna()

calculated_revenue = df["qty"] * df["unit_price"]

mismatches = (
    valid_revenue &
    ~df["revenue"].eq(calculated_revenue)
)

print("Existing revenue mismatches:", mismatches.sum())

# Check whether missing revenue can be recovered

recoverable = (
    df["revenue"].isna() &
    df["qty"].notna() &
    df["unit_price"].notna()
)

print("Revenue records that can be recovered:", recoverable.sum())
print(
    "Missing revenue records without enough information:",
    df["revenue"].isna().sum() - recoverable.sum()
)




# Fill missing revenue values
df["revenue"] = df["revenue"].fillna(
    df["qty"] * df["unit_price"]
)

print("\nREVENUE CLEANING RESULTS:")
print("Remaining missing revenue:", df["revenue"].isna().sum())

# Investigate negative transactions

negative_records = df[
    (df["qty"] < 0) | (df["revenue"] < 0)
]

print("\nNEGATIVE TRANSACTION INVESTIGATION:")
print("Total negative records:", len(negative_records))

negative_mismatches = (
    negative_records["revenue"] !=
    negative_records["qty"] * negative_records["unit_price"]
)

print("Negative transaction formula mismatches:", negative_mismatches.sum())

print("\nNEGATIVE TRANSACTION SAMPLE:")
print(negative_records.head(10).to_string(index=False))

# Final dataset validation

print("\nFINAL DATASET VALIDATION:")

print("\n1. Dataset shape:")
print(df.shape)

print("\n2. Missing values:")
print(df.isna().sum())

print("\n3. Duplicate records:")
print(df.duplicated().sum())

print("\n4. Unique cities:")
print(sorted(df["city"].unique()))

print("\n5. Date range:")
print(df["date"].min(), "to", df["date"].max())

print("\n6. Revenue formula mismatches:")
print((df["revenue"] != df["qty"] * df["unit_price"]).sum())

print("\n7. Negative transactions preserved:")
print(((df["qty"] < 0) | (df["revenue"] < 0)).sum())


# Save cleaned dataset

OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

output_file = OUTPUT_DIR / "sales_cleaned.csv"

df.to_csv(output_file, index=False)

print("\nCLEANED DATASET SAVED SUCCESSFULLY!")
print("File location:", output_file)
print("Final dataset shape:", df.shape)


