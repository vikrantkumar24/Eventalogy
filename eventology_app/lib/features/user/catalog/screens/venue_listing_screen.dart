import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/utils/image_url.dart';
import '../../../../core/widgets/responsive_web_container.dart';
import '../../../../core/widgets/web_footer.dart';
import '../../../../core/widgets/web_nav_bar.dart';
import '../../../../models/venue_model.dart';
import '../../../../services/public_catalog_service.dart';

class VenueListingScreen extends StatefulWidget {
  const VenueListingScreen({super.key});

  @override
  State<VenueListingScreen> createState() => _VenueListingScreenState();
}

class _VenueListingScreenState extends State<VenueListingScreen> {
  static const List<String> _spaceTypes = [
    'All',
    'Heritage Palace',
    'Banquet Hall',
    'Resort',
    'Party Lawn',
    'Convention',
    'Hotel',
    'Rooftop',
  ];

  final TextEditingController _searchCtrl = TextEditingController();
  Timer? _debounce;
  String _query = '';
  String _spaceType = 'All';
  int _minCapacity = 0;
  bool _loading = true;
  bool _error = false;
  int _reloadToken = 0;
  int _requestSerial = 0;
  List<VenueModel> _venues = const [];

  @override
  void initState() {
    super.initState();
    _loadVenues();
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _searchCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadVenues() async {
    final serial = ++_requestSerial;
    setState(() {
      _loading = true;
      _error = false;
    });
    try {
      final result = await PublicCatalogService.fetchCatalog(
        tab: 'venues',
        limit: 48,
        q: _query,
        force: _reloadToken > 0,
      );
      if (!mounted || serial != _requestSerial) return;
      setState(() {
        _venues = result.venues;
        _loading = false;
      });
    } catch (_) {
      if (!mounted || serial != _requestSerial) return;
      setState(() {
        _error = true;
        _loading = false;
      });
    }
  }

  void _onSearchChanged(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 300), () {
      final next = value.trim();
      if (next == _query) return;
      _query = next;
      _loadVenues();
    });
  }

  bool _matchesSpaceType(String value, String selected) {
    if (selected == 'All') return true;
    final s = value.toLowerCase();
    if (selected == 'Heritage Palace') {
      return s.contains('palace') || s.contains('heritage');
    }
    if (selected == 'Banquet Hall') {
      return s.contains('banquet') || s.contains('hall');
    }
    if (selected == 'Resort') return s.contains('resort');
    if (selected == 'Party Lawn') {
      return s.contains('lawn') ||
          s.contains('garden') ||
          s.contains('outdoor');
    }
    if (selected == 'Convention') return s.contains('convention');
    if (selected == 'Hotel') return s.contains('hotel');
    if (selected == 'Rooftop') return s.contains('rooftop');
    return s.contains(selected.toLowerCase());
  }

  List<VenueModel> get _filteredVenues {
    return _venues.where((venue) {
      final typeMatch = _matchesSpaceType(venue.venueTypeId, _spaceType);
      final capacityMatch = venue.capacity >= _minCapacity;
      return typeMatch && capacityMatch;
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    final isDesktop = MediaQuery.of(context).size.width >= 960;
    final filtered = _filteredVenues;

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: isDesktop
          ? const WebNavBar(currentIndex: 2)
          : AppBar(
              backgroundColor: AppColors.background,
              elevation: 0,
              title: const Text(
                'Venues',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w600,
                  color: AppColors.textPrimary,
                ),
              ),
              centerTitle: true,
              bottom: const PreferredSize(
                preferredSize: Size.fromHeight(1),
                child: Divider(height: 1, color: AppColors.glassBorder),
              ),
            ),
      body: SingleChildScrollView(
        child: Column(
          children: [
            Container(
              width: double.infinity,
              padding: EdgeInsets.symmetric(vertical: isDesktop ? 36 : 20),
              decoration: const BoxDecoration(
                color: AppColors.background,
                border: Border(
                  bottom: BorderSide(color: AppColors.glassBorder),
                ),
              ),
              child: ResponsiveWebContainer(
                maxWidth: 1240,
                padding: EdgeInsets.symmetric(horizontal: isDesktop ? 32 : 20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Venues',
                      style: TextStyle(
                        color: AppColors.textPrimary,
                        fontSize: isDesktop ? 26 : 20,
                        fontWeight: FontWeight.w600,
                        letterSpacing: -0.4,
                      ),
                    ),
                    const SizedBox(height: 6),
                    const Text(
                      'Search event spaces across India, with capacity, photos and indicative pricing.',
                      style: TextStyle(
                        color: AppColors.textSecondary,
                        fontSize: 13.5,
                        height: 1.35,
                      ),
                    ),
                    const SizedBox(height: 16),
                    TextField(
                      controller: _searchCtrl,
                      onChanged: _onSearchChanged,
                      decoration: InputDecoration(
                        hintText: 'Search city, venue or space type',
                        hintStyle: const TextStyle(
                          color: AppColors.textSecondary,
                          fontSize: 13.5,
                        ),
                        prefixIcon: const Icon(
                          Icons.search_rounded,
                          color: AppColors.textSecondary,
                          size: 20,
                        ),
                        filled: true,
                        fillColor: AppColors.surface,
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 13,
                        ),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(10),
                          borderSide: const BorderSide(
                            color: AppColors.glassBorder,
                          ),
                        ),
                        enabledBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(10),
                          borderSide: const BorderSide(
                            color: AppColors.glassBorder,
                          ),
                        ),
                        focusedBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(10),
                          borderSide: BorderSide(
                            color: AppColors.primary.withValues(alpha: 0.7),
                          ),
                        ),
                      ),
                      style: const TextStyle(
                        color: AppColors.textPrimary,
                        fontSize: 13.5,
                      ),
                    ),
                    const SizedBox(height: 12),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: _spaceTypes.map((type) {
                        final active = _spaceType == type;
                        return ChoiceChip(
                          label: Text(type),
                          selected: active,
                          onSelected: (_) => setState(() => _spaceType = type),
                          showCheckmark: false,
                          backgroundColor: AppColors.surface,
                          selectedColor: AppColors.primary.withValues(
                            alpha: 0.2,
                          ),
                          side: BorderSide(
                            color: active
                                ? AppColors.primary.withValues(alpha: 0.65)
                                : AppColors.glassBorder,
                          ),
                          labelStyle: TextStyle(
                            color: active
                                ? AppColors.textPrimary
                                : AppColors.textSecondary,
                            fontSize: 12.5,
                            fontWeight: active
                                ? FontWeight.w600
                                : FontWeight.w500,
                          ),
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        const Icon(
                          Icons.people_outline_rounded,
                          size: 16,
                          color: AppColors.textSecondary,
                        ),
                        const SizedBox(width: 6),
                        DropdownButtonHideUnderline(
                          child: DropdownButton<int>(
                            value: _minCapacity,
                            dropdownColor: AppColors.surfaceLighter,
                            icon: const Icon(
                              Icons.keyboard_arrow_down_rounded,
                              size: 18,
                              color: AppColors.textSecondary,
                            ),
                            style: const TextStyle(
                              color: AppColors.textPrimary,
                              fontSize: 12.5,
                              fontWeight: FontWeight.w500,
                            ),
                            items: const [
                              DropdownMenuItem(
                                value: 0,
                                child: Text('Any capacity'),
                              ),
                              DropdownMenuItem(
                                value: 300,
                                child: Text('300+ guests'),
                              ),
                              DropdownMenuItem(
                                value: 500,
                                child: Text('500+ guests'),
                              ),
                              DropdownMenuItem(
                                value: 1000,
                                child: Text('1,000+ guests'),
                              ),
                              DropdownMenuItem(
                                value: 2000,
                                child: Text('2,000+ guests'),
                              ),
                            ],
                            onChanged: (value) {
                              setState(() => _minCapacity = value ?? 0);
                            },
                          ),
                        ),
                        const Spacer(),
                        if (!_loading && !_error)
                          Text(
                            '${filtered.length} venue${filtered.length == 1 ? '' : 's'} shown',
                            style: const TextStyle(
                              color: AppColors.textSecondary,
                              fontSize: 12,
                            ),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
            Padding(
              padding: EdgeInsets.symmetric(vertical: isDesktop ? 32 : 20),
              child: ResponsiveWebContainer(
                maxWidth: 1240,
                padding: EdgeInsets.symmetric(horizontal: isDesktop ? 32 : 20),
                child: _buildBody(filtered),
              ),
            ),
            if (isDesktop) const WebFooter(),
          ],
        ),
      ),
    );
  }

  Widget _buildBody(List<VenueModel> venues) {
    if (_loading) {
      return const Padding(
        padding: EdgeInsets.all(60.0),
        child: Center(
          child: CircularProgressIndicator(color: AppColors.primary),
        ),
      );
    }
    if (_error) {
      return _buildError();
    }
    if (venues.isEmpty) {
      return Padding(
        padding: const EdgeInsets.all(60.0),
        child: Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(
                Icons.apartment_outlined,
                size: 42,
                color: AppColors.textSecondary,
              ),
              const SizedBox(height: 14),
              Text(
                _query.isNotEmpty || _spaceType != 'All' || _minCapacity > 0
                    ? 'No venues match those filters'
                    : 'No venues listed yet',
                style: const TextStyle(
                  color: AppColors.textPrimary,
                  fontSize: 16,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 6),
              const Text(
                'Try a different city, space type or capacity.',
                textAlign: TextAlign.center,
                style: TextStyle(color: AppColors.textSecondary, fontSize: 13),
              ),
              const SizedBox(height: 14),
              OutlinedButton(
                onPressed: () {
                  _debounce?.cancel();
                  _searchCtrl.clear();
                  _query = '';
                  _spaceType = 'All';
                  _minCapacity = 0;
                  _loadVenues();
                },
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppColors.textPrimary,
                  side: const BorderSide(color: AppColors.glassBorder),
                ),
                child: const Text('Clear filters'),
              ),
            ],
          ),
        ),
      );
    }

    return LayoutBuilder(
      builder: (context, constraints) {
        final crossAxisCount = constraints.maxWidth >= 1020
            ? 3
            : (constraints.maxWidth >= 640 ? 2 : 1);
        const spacing = 20.0;
        final cardWidth =
            (constraints.maxWidth - spacing * (crossAxisCount - 1)) /
            crossAxisCount;
        return Wrap(
          spacing: spacing,
          runSpacing: spacing,
          children: venues
              .map(
                (venue) => SizedBox(
                  width: cardWidth,
                  child: _buildVenueCard(context, venue),
                ),
              )
              .toList(),
        );
      },
    );
  }

  Widget _buildError() {
    return Padding(
      padding: const EdgeInsets.all(40),
      child: Column(
        children: [
          const Icon(
            Icons.cloud_off_rounded,
            color: AppColors.textSecondary,
            size: 36,
          ),
          const SizedBox(height: 12),
          const Text(
            "Couldn't load venues. Check your connection and try again.",
            textAlign: TextAlign.center,
            style: TextStyle(color: AppColors.textSecondary, fontSize: 13.5),
          ),
          const SizedBox(height: 14),
          OutlinedButton(
            onPressed: () {
              _reloadToken++;
              _loadVenues();
            },
            style: OutlinedButton.styleFrom(
              foregroundColor: AppColors.textPrimary,
              side: const BorderSide(color: AppColors.glassBorder),
              minimumSize: const Size(0, 44),
            ),
            child: const Text('Try again'),
          ),
        ],
      ),
    );
  }

  Widget _buildVenueCard(BuildContext context, VenueModel venue) {
    final rateLabel = venue.priceFrom != null
        ? 'From ₹${NumberFormat('#,##,###', 'en_IN').format(venue.priceFrom)} / day'
        : 'Price on request';

    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.glassBorder),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => context.push('/venues/${venue.venueId}'),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              height: 160,
              width: double.infinity,
              color: AppColors.surfaceLighter,
              child: venue.images.isNotEmpty
                  ? Image.network(
                      appImageUrl(venue.images.first),
                      fit: BoxFit.cover,
                      errorBuilder: (_, _, _) => const Center(
                        child: Icon(
                          Icons.apartment_outlined,
                          size: 32,
                          color: AppColors.textSecondary,
                        ),
                      ),
                    )
                  : const Center(
                      child: Icon(
                        Icons.apartment_outlined,
                        size: 32,
                        color: AppColors.textSecondary,
                      ),
                    ),
            ),
            Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(
                        child: Text(
                          venue.name,
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w600,
                            color: AppColors.textPrimary,
                          ),
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                      if (venue.verified) ...[
                        const SizedBox(width: 8),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 7,
                            vertical: 3,
                          ),
                          decoration: BoxDecoration(
                            color: AppColors.success.withValues(alpha: 0.12),
                            borderRadius: BorderRadius.circular(6),
                          ),
                          child: const Text(
                            'Verified',
                            style: TextStyle(
                              color: AppColors.success,
                              fontSize: 10.5,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    venue.locationId,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: AppColors.textSecondary,
                      fontSize: 12.5,
                    ),
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    children: [
                      if (venue.venueTypeId.isNotEmpty) _tag(venue.venueTypeId),
                      if (venue.capacity > 0)
                        _tag(
                          '${NumberFormat('#,##,###', 'en_IN').format(venue.capacity)} guests',
                        ),
                    ],
                  ),
                  const SizedBox(height: 14),
                  Text(
                    rateLabel,
                    style: const TextStyle(
                      color: AppColors.primaryLight,
                      fontSize: 12.5,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 12),
                  SizedBox(
                    width: double.infinity,
                    child: OutlinedButton(
                      onPressed: () => context.push('/venues/${venue.venueId}'),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: AppColors.textPrimary,
                        side: const BorderSide(color: AppColors.glassBorder),
                        minimumSize: const Size(0, 40),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(10),
                        ),
                      ),
                      child: const Text('View venue'),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _tag(String text) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: AppColors.background,
        borderRadius: BorderRadius.circular(6),
        border: Border.all(color: AppColors.glassBorder),
      ),
      child: Text(
        text,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: const TextStyle(
          color: AppColors.textSecondary,
          fontSize: 11.5,
          fontWeight: FontWeight.w500,
        ),
      ),
    );
  }
}
