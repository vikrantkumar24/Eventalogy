import '../../../models/event_type_model.dart';
import '../../../models/location_model.dart';

const String kOtherCustomEventOption = 'Other / Custom Event';
const String kOtherCustomCityOption = 'Other / Custom City';
const String kOtherCustomCountryOption = 'Other / International';
const String kOtherCustomVenueStyleOption = 'Other / Custom Style';

const List<String> kDefaultEventTypes = [
  'Wedding',
  'Corporate Summit',
  'Product Launch',
  'Conference & Expo',
  'Concert & Festival',
  'Reception Gala',
  'Executive Offsite',
  'Birthday & Private Celebration',
  'Alumni Gala',
  'Hackathon',
];

const List<String> kDefaultVenueStyles = [
  'Heritage Palace / Ballroom',
  'Open Luxury Lawn',
  'Convention Arena / Expo Hall',
  'Boutique Hotel / Rooftop',
  'Beachfront / Destination Resort',
  'Industrial Warehouse / Studio',
];

const List<String> kDefaultBudgetPresets = [
  '₹10 Lakhs',
  '₹25 Lakhs',
  '₹50 Lakhs',
  '₹1 Crore+',
  'Flexible / Request Quote',
];

/// Curated Indian States & Union Territories -> major event cities.
/// Dynamically merged with Firestore `locations` at runtime.
const Map<String, List<String>> kIndiaStateCitiesCatalog = {
  'Andhra Pradesh': ['Tirupati', 'Vijayawada', 'Visakhapatnam'],
  'Assam': ['Dibrugarh', 'Guwahati', 'Kaziranga'],
  'Bihar': ['Gaya', 'Muzaffarpur', 'Patna'],
  'Chandigarh': ['Chandigarh'],
  'Chhattisgarh': ['Bhilai', 'Bilaspur', 'Korba', 'Naya Raipur', 'Raipur'],
  'Delhi': ['Aerocity', 'Dwarka', 'New Delhi', 'South Delhi'],
  'Goa': ['Calangute', 'North Goa', 'Panaji', 'South Goa'],
  'Gujarat': ['Ahmedabad', 'Gandhinagar', 'Rajkot', 'Surat', 'Vadodara'],
  'Haryana': ['Faridabad', 'Gurugram', 'Manesar', 'Panchkula'],
  'Himachal Pradesh': ['Dharamshala', 'Manali', 'Shimla'],
  'Jammu & Kashmir': ['Gulmarg', 'Jammu', 'Srinagar'],
  'Jharkhand': ['Dhanbad', 'Jamshedpur', 'Ranchi'],
  'Karnataka': ['Bengaluru', 'Coorg', 'Mangaluru', 'Mysuru'],
  'Kerala': ['Kochi', 'Kozhikode', 'Kumarakom', 'Munnar', 'Thiruvananthapuram'],
  'Madhya Pradesh': ['Bhopal', 'Gwalior', 'Indore', 'Jabalpur', 'Ujjain'],
  'Maharashtra': ['Alibaug', 'Lonavala', 'Mumbai', 'Nagpur', 'Nashik', 'Pune'],
  'Meghalaya': ['Shillong'],
  'Odisha': ['Bhubaneswar', 'Cuttack', 'Puri'],
  'Puducherry': ['Auroville', 'Puducherry'],
  'Punjab': ['Amritsar', 'Jalandhar', 'Ludhiana', 'Mohali'],
  'Rajasthan': ['Jaipur', 'Jaisalmer', 'Jodhpur', 'Pushkar', 'Udaipur'],
  'Sikkim': ['Gangtok'],
  'Tamil Nadu': ['Chennai', 'Coimbatore', 'Madurai', 'Mahabalipuram'],
  'Telangana': ['Hyderabad', 'Secunderabad', 'Warangal'],
  'Tripura': ['Agartala'],
  'Uttar Pradesh': [
    'Agra',
    'Greater Noida',
    'Kanpur',
    'Lucknow',
    'Noida',
    'Varanasi',
  ],
  'Uttarakhand': ['Dehradun', 'Mussoorie', 'Nainital', 'Rishikesh'],
  'West Bengal': ['Darjeeling', 'Kolkata', 'Siliguri'],
};

/// Groups common duplicate/overlapping event type names together so the
/// planner does not show near-identical options such as "Birthday",
/// "Birthday Party" and "Birthday & Private Celebration".
String canonicalEventTypeKey(String name) {
  final normalized = name
      .toLowerCase()
      .replaceAll(RegExp(r'[^a-z0-9 ]'), ' ')
      .replaceAll(RegExp(r'\s+'), ' ')
      .trim();
  const aliases = <String, String>{
    'birthday': 'birthday private celebration',
    'birthday party': 'birthday private celebration',
    'birthday celebration': 'birthday private celebration',
    'birthday private celebration': 'birthday private celebration',
    'conference': 'conference expo',
    'conference expo': 'conference expo',
    'corporate conference': 'conference expo',
    'corporate event': 'corporate summit',
    'corporate summit': 'corporate summit',
    'concert': 'concert festival',
    'concert festival': 'concert festival',
    'music festival': 'concert festival',
  };
  return aliases[normalized] ?? normalized;
}

/// Merges curated default event types with active Firestore event types,
/// deduplicating case-insensitively and always appending [kOtherCustomEventOption].
List<String> mergeEventTypes(List<EventTypeModel> firestoreEventTypes) {
  final seenKeys = <String>{};
  final merged = <String>[];

  for (final item in kDefaultEventTypes) {
    final trimmed = item.trim();
    if (trimmed.isNotEmpty && seenKeys.add(canonicalEventTypeKey(trimmed))) {
      merged.add(trimmed);
    }
  }

  for (final model in firestoreEventTypes) {
    final trimmed = model.name.trim();
    if (trimmed.isNotEmpty &&
        trimmed.toLowerCase() != kOtherCustomEventOption.toLowerCase() &&
        seenKeys.add(canonicalEventTypeKey(trimmed))) {
      merged.add(trimmed);
    }
  }

  merged.add(kOtherCustomEventOption);
  return merged;
}

const Set<String> _kCanonicalIndiaStates = {
  'andhra pradesh',
  'arunachal pradesh',
  'assam',
  'bihar',
  'chandigarh',
  'chhattisgarh',
  'dadra and nagar haveli and daman and diu',
  'delhi',
  'goa',
  'gujarat',
  'haryana',
  'himachal pradesh',
  'jammu & kashmir',
  'jammu and kashmir',
  'jharkhand',
  'karnataka',
  'kerala',
  'ladakh',
  'lakshadweep',
  'madhya pradesh',
  'maharashtra',
  'manipur',
  'meghalaya',
  'mizoram',
  'nagaland',
  'odisha',
  'puducherry',
  'punjab',
  'rajasthan',
  'sikkim',
  'tamil nadu',
  'telangana',
  'tripura',
  'uttar pradesh',
  'uttarakhand',
  'west bengal',
  'andaman and nicobar islands',
};

const Map<String, String> _kCityAliases = {'lonavla': 'Lonavala'};

const Map<String, String> _kStateAliases = {
  'jammu and kashmir': 'Jammu & Kashmir',
};

const Map<String, String> _kCityStateOverrides = {
  'dandeli': 'Karnataka',
  'amboli': 'Maharashtra',
};

/// Builds a Country -> State -> Sorted Cities catalog by merging
/// [kIndiaStateCitiesCatalog] with live Firestore [LocationModel] entries.
Map<String, Map<String, List<String>>> buildLocationCatalog(
  List<LocationModel> firestoreLocations,
) {
  final raw = <String, Map<String, Map<String, String>>>{
    'India': {
      for (final entry in kIndiaStateCitiesCatalog.entries)
        entry.key: {for (final city in entry.value) city.toLowerCase(): city},
    },
  };

  for (final loc in firestoreLocations) {
    final country = loc.country.trim().isNotEmpty
        ? loc.country.trim()
        : 'India';
    var state = loc.state.trim();
    var city = loc.city.trim();
    if (state.isEmpty || city.isEmpty) continue;

    final alias = _kCityAliases[city.toLowerCase()];
    if (alias != null) city = alias;

    final countryKey = _findIgnoreCaseKey(raw.keys, country) ?? country;
    if (countryKey == 'India') {
      final stateAlias = _kStateAliases[state.toLowerCase()];
      if (stateAlias != null) state = stateAlias;
      final stateOverride = _kCityStateOverrides[city.toLowerCase()];
      if (stateOverride != null) state = stateOverride;
      // Ignore dirty Firestore docs where a city name was stored in `state`.
      if (!_kCanonicalIndiaStates.contains(state.toLowerCase())) continue;
    }

    final statesMap = raw.putIfAbsent(countryKey, () => {});
    final stateKey = _findIgnoreCaseKey(statesMap.keys, state) ?? state;
    final citiesMap = statesMap.putIfAbsent(stateKey, () => {});
    citiesMap.putIfAbsent(city.toLowerCase(), () => city);
  }

  final sorted = <String, Map<String, List<String>>>{};
  final countryKeys = raw.keys.toList()
    ..sort((a, b) {
      if (a == 'India') return -1;
      if (b == 'India') return 1;
      return a.compareTo(b);
    });

  for (final country in countryKeys) {
    final stateEntries = raw[country]!;
    final stateKeys = stateEntries.keys.toList()..sort();
    sorted[country] = {
      for (final state in stateKeys)
        state: (stateEntries[state]!.values.toList()..sort()),
    };
  }

  return sorted;
}

String? _findIgnoreCaseKey(Iterable<String> keys, String target) {
  final lower = target.toLowerCase();
  for (final k in keys) {
    if (k.toLowerCase() == lower) return k;
  }
  return null;
}
