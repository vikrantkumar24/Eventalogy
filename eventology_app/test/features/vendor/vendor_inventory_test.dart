import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:eventology_app/features/vendor/inventory/vendor_inventory_view.dart';
import 'package:eventology_app/models/partner_inventory_model.dart';
import 'package:eventology_app/models/partner_models.dart';
import 'package:eventology_app/services/file_pick_service.dart';
import 'package:eventology_app/services/partner_api_service.dart';

class FakeInventoryApiService extends PartnerApiService {
  List<PartnerInventoryItemModel> items;
  List<PartnerCategoryOption> categories = defaultPartnerCategories;
  final List<String> templateCalls = [];
  final List<Map<String, dynamic>> importCalls = [];
  final List<PartnerInventoryItemModel> created = [];
  final List<Map<String, dynamic>> updated = [];
  final List<String> deleted = [];
  InventoryImportResultModel? previewResult;
  InventoryImportResultModel? commitResult;
  bool failImport = false;

  FakeInventoryApiService({List<PartnerInventoryItemModel>? items})
    : items = items ?? [];

  @override
  Future<List<PartnerCategoryOption>> fetchCategories() async => categories;

  @override
  Future<List<PartnerInventoryItemModel>> fetchInventory() async => List.of(items);

  @override
  Future<PartnerInventoryItemModel> createInventoryItem(
    PartnerInventoryItemModel item,
  ) async {
    created.add(item);
    final saved = PartnerInventoryItemModel.fromMap({
      ...item.toMap(),
      'itemId': 'inv_new_${items.length + 1}',
    });
    items.add(saved);
    return saved;
  }

  @override
  Future<PartnerInventoryItemModel> updateInventoryItem(
    String itemId,
    PartnerInventoryItemModel item,
  ) async {
    updated.add({'itemId': itemId, ...item.toMap()});
    final saved = PartnerInventoryItemModel.fromMap({
      ...item.toMap(),
      'itemId': itemId,
    });
    items = items.map((e) => e.itemId == itemId ? saved : e).toList();
    return saved;
  }

  @override
  Future<void> deleteInventoryItem(String itemId) async {
    deleted.add(itemId);
    items.removeWhere((e) => e.itemId == itemId);
  }

  @override
  Future<TemplateDownload> downloadInventoryTemplate({
    String? categoryId,
    String format = 'csv',
  }) async {
    templateCalls.add('$categoryId:$format');
    return TemplateDownload(
      bytes: Uint8List.fromList([1, 2, 3, 4]),
      fileName: 'inventory_template.$format',
      mimeType: format == 'xlsx' ? 'application/vnd.ms-excel' : 'text/csv',
    );
  }

  @override
  Future<InventoryImportResultModel> importInventory({
    required PickedUploadFile file,
    bool commit = false,
    String? categoryId,
  }) async {
    importCalls.add({
      'fileName': file.name,
      'commit': commit,
      'categoryId': categoryId,
    });
    if (failImport) throw Exception('Import failed: bad file');
    if (commit) {
      final committed =
          commitResult ??
          const InventoryImportResultModel(
            committed: true,
            importedCount: 2,
            rows: [
              InventoryImportRowResult(row: 1, itemName: 'LED Par', status: 'ok'),
              InventoryImportRowResult(row: 2, itemName: 'Truss', status: 'ok'),
            ],
          );
      final importedItem = const PartnerInventoryItemModel(
        itemId: 'inv_imported',
        categoryId: 'cat_sound_lighting',
        itemName: 'LED Par',
        unit: 'piece',
        quantity: 10,
        rateType: 'rental',
        rentalRate: 700,
        photoUrl: 'https://img.test/par.jpg',
      );
      items.add(importedItem);
      return committed;
    }
    return previewResult ??
        const InventoryImportResultModel(
          preview: true,
          items: [
            PartnerInventoryItemModel(
              categoryId: 'cat_sound_lighting',
              itemName: 'LED Par',
              unit: 'piece',
              quantity: 10,
              rateType: 'rental',
              rentalRate: 700,
              photoUrl: 'https://img.test/par.jpg',
            ),
          ],
          rows: [
            InventoryImportRowResult(row: 1, itemName: 'LED Par', status: 'ok'),
            InventoryImportRowResult(
              row: 2,
              itemName: '',
              status: 'error',
              message: 'Unit is required',
            ),
          ],
          errors: [
            InventoryImportError(row: 2, field: 'unit', message: 'Unit is required'),
          ],
        );
  }
}

void main() {
  void configureViewport(WidgetTester tester) {
    tester.view.physicalSize = const Size(1200, 2000);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
  }

  const sampleItem = PartnerInventoryItemModel(
    itemId: 'inv_1',
    categoryId: 'cat_sound_lighting',
    itemName: 'LED Par Light',
    specification: '18W RGBW',
    unit: 'piece',
    quantity: 12,
    rateType: 'rental',
    rentalRate: 1200,
    photoUrl: 'https://img.test/led.jpg',
  );

  Widget buildApp({
    required PartnerApiService api,
    UploadFilePicker? picker,
    TemplateSaver? saver,
  }) {
    return MaterialApp(
      theme: ThemeData.dark(),
      home: VendorInventoryView(
        api: api,
        filePicker: picker,
        saveTemplate: saver,
      ),
    );
  }

  Future<void> tapKey(WidgetTester tester, String key) async {
    final finder = find.byKey(Key(key));
    await tester.ensureVisible(finder);
    await tester.pumpAndSettle();
    await tester.tap(finder);
    await tester.pumpAndSettle();
  }

  Future<void> enterKey(WidgetTester tester, String key, String value) async {
    final finder = find.byKey(Key(key));
    await tester.ensureVisible(finder);
    await tester.pumpAndSettle();
    await tester.enterText(finder, value);
    await tester.pump();
  }

  group('VendorInventoryView', () {
    testWidgets('lists inventory items and downloads CSV/XLSX templates', (tester) async {
      configureViewport(tester);
      final api = FakeInventoryApiService(items: [sampleItem]);
      final savedFiles = <String>[];
      await tester.pumpWidget(
        buildApp(
          api: api,
          saver: ({
            required String fileName,
            required Uint8List bytes,
            required String mimeType,
          }) async {
            savedFiles.add('$fileName:${bytes.length}');
            return true;
          },
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('LED Par Light'), findsOneWidget);
      expect(find.textContaining('12 piece'), findsOneWidget);
      expect(find.textContaining('Sound, Lighting & AV'), findsOneWidget);
      expect(find.textContaining('₹1200 / day'), findsOneWidget);
      expect(find.text('1 items'), findsOneWidget);

      await tapKey(tester, 'download_csv_template_button');
      expect(api.templateCalls.last, 'null:csv');
      expect(savedFiles.last, 'inventory_template.csv:4');
      expect(find.textContaining('CSV template saved'), findsOneWidget);

      await tester.pump(const Duration(seconds: 5));
      await tester.pumpAndSettle();
      await tapKey(tester, 'download_xlsx_template_button');
      expect(api.templateCalls.last, 'null:xlsx');
      expect(savedFiles.last, 'inventory_template.xlsx:4');
      expect(find.textContaining('XLSX template saved'), findsOneWidget);
    });

    testWidgets('add form shows validation errors for missing unit, quantity, rate and photo', (tester) async {
      configureViewport(tester);
      final api = FakeInventoryApiService();
      await tester.pumpWidget(buildApp(api: api));
      await tester.pumpAndSettle();

      expect(find.text('No inventory items yet'), findsOneWidget);
      await tapKey(tester, 'add_inventory_item_button');
      expect(find.byKey(const Key('inventory_save_button')), findsOneWidget);

      await tapKey(tester, 'inventory_save_button');
      expect(find.byKey(const Key('inventory_form_error_summary')), findsOneWidget);
      expect(find.text('Category is required'), findsOneWidget);
      expect(find.text('Item name is required'), findsOneWidget);
      expect(find.text('Unit is required'), findsOneWidget);
      expect(find.text('Quantity is required and must be greater than 0'), findsOneWidget);
      expect(find.text('Rental rate is required'), findsOneWidget);
      expect(find.text('Photo URL is required'), findsOneWidget);
      expect(api.created, isEmpty);

      // Fill valid values including VL-01 fields.
      await tester.tap(find.byKey(const Key('inventory_field_categoryId')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Sound, Lighting & AV').last);
      await tester.pumpAndSettle();
      await enterKey(tester, 'inventory_field_itemName', 'LED Par Light');
      await enterKey(tester, 'inventory_field_specification', '18W RGBW');
      await enterKey(tester, 'inventory_field_unit', 'piece');
      await enterKey(tester, 'inventory_field_quantity', '6');
      await enterKey(tester, 'inventory_field_rentalRate', '1500');
      await enterKey(tester, 'inventory_field_rateCover', '8 hours + setup');
      await enterKey(tester, 'inventory_field_extraCharge', '250');
      await enterKey(tester, 'inventory_field_manpowerCharge', '300');
      await enterKey(tester, 'inventory_field_transportIncludedKm', '20');
      await enterKey(tester, 'inventory_field_transportCharge', '40');
      await enterKey(tester, 'inventory_field_setupTime', '45 min');
      await enterKey(tester, 'inventory_field_strikeTime', '30 min');
      await enterKey(tester, 'inventory_field_stagesIncluded', 'load-in, setup, show');
      await enterKey(tester, 'inventory_field_photoUrl', 'https://img.test/par.jpg');
      await enterKey(tester, 'inventory_field_licenseRef', 'PSARA-123');
      await enterKey(tester, 'inventory_field_notes', 'Fragile');
      await tapKey(tester, 'inventory_field_manpowerIncluded');

      await tapKey(tester, 'inventory_save_button');
      expect(api.created, hasLength(1));
      final created = api.created.single;
      expect(created.itemName, 'LED Par Light');
      expect(created.unit, 'piece');
      expect(created.quantity, 6);
      expect(created.rateType, 'rental');
      expect(created.rentalRate, 1500);
      expect(created.rateCover, '8 hours + setup');
      expect(created.extraCharge, 250);
      expect(created.manpowerIncluded, isTrue);
      expect(created.manpowerCharge, 300);
      expect(created.transportIncludedKm, 20);
      expect(created.transportCharge, 40);
      expect(created.setupTime, '45 min');
      expect(created.strikeTime, '30 min');
      expect(created.stagesIncluded, 'load-in, setup, show');
      expect(created.photoUrl, 'https://img.test/par.jpg');
      expect(created.licenseRef, 'PSARA-123');
      expect(created.notes, 'Fragile');
      expect(find.text('LED Par Light'), findsOneWidget);
    });

    testWidgets('requires one-time rate when rate type is one_time', (tester) async {
      configureViewport(tester);
      final api = FakeInventoryApiService();
      await tester.pumpWidget(buildApp(api: api));
      await tester.pumpAndSettle();
      await tapKey(tester, 'add_inventory_item_button');

      await tester.tap(find.byKey(const Key('inventory_field_rateType')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('One-time').last);
      await tester.pumpAndSettle();
      await enterKey(tester, 'inventory_field_unit', 'event');
      await enterKey(tester, 'inventory_field_quantity', '1');
      await enterKey(tester, 'inventory_field_photoUrl', 'https://img.test/a.jpg');
      await tapKey(tester, 'inventory_save_button');
      expect(find.text('One-time rate is required'), findsOneWidget);
      expect(find.text('Rental rate is required'), findsNothing);
    });

    testWidgets('edit and delete item use PUT/DELETE endpoints', (tester) async {
      configureViewport(tester);
      final api = FakeInventoryApiService(items: [sampleItem]);
      await tester.pumpWidget(buildApp(api: api));
      await tester.pumpAndSettle();

      await tapKey(tester, 'edit_inventory_inv_1');
      expect(find.text('Edit inventory item'), findsOneWidget);
      await enterKey(tester, 'inventory_field_quantity', '20');
      await tapKey(tester, 'inventory_save_button');
      expect(api.updated, hasLength(1));
      expect(api.updated.single['itemId'], 'inv_1');
      expect(api.updated.single['quantity'], 20);
      expect(find.textContaining('20 piece'), findsOneWidget);

      await tapKey(tester, 'delete_inventory_inv_1');
      expect(find.text('Delete inventory item?'), findsOneWidget);
      await tapKey(tester, 'confirm_delete_inventory_button');
      expect(api.deleted, ['inv_1']);
      expect(find.text('No inventory items yet'), findsOneWidget);
    });

    testWidgets('upload CSV shows preview rows/errors then commits saved rows', (tester) async {
      configureViewport(tester);
      final api = FakeInventoryApiService();
      Future<PickedUploadFile?> picker({
        List<String>? allowedExtensions,
        int? maxBytes,
      }) async {
        expect(allowedExtensions, containsAll(['csv', 'xlsx']));
        return PickedUploadFile(
          name: 'filled_inventory.csv',
          bytes: Uint8List.fromList([1, 2, 3]),
          mimeType: 'text/csv',
        );
      }

      await tester.pumpWidget(buildApp(api: api, picker: picker));
      await tester.pumpAndSettle();

      await tapKey(tester, 'upload_inventory_button');
      expect(api.importCalls, hasLength(1));
      expect(api.importCalls.first['commit'], isFalse);
      expect(api.importCalls.first['fileName'], 'filled_inventory.csv');
      expect(find.byKey(const Key('inventory_import_result')), findsOneWidget);
      expect(find.text('Preview · 1 rows parsed'), findsOneWidget);
      expect(find.textContaining('Row 1'), findsOneWidget);
      expect(find.textContaining('LED Par'), findsWidgets);
      expect(find.textContaining('Row 2 · unit: Unit is required'), findsOneWidget);
      expect(find.byKey(const Key('commit_inventory_import_button')), findsOneWidget);

      await tapKey(tester, 'commit_inventory_import_button');
      expect(api.importCalls, hasLength(2));
      expect(api.importCalls.last['commit'], isTrue);
      expect(find.textContaining('Import complete'), findsOneWidget);
      expect(find.textContaining('2 saved'), findsOneWidget);
      expect(find.text('LED Par'), findsWidgets);
    });

    testWidgets('import failure shows visible API error', (tester) async {
      configureViewport(tester);
      final api = FakeInventoryApiService()..failImport = true;
      Future<PickedUploadFile?> picker({
        List<String>? allowedExtensions,
        int? maxBytes,
      }) async {
        return PickedUploadFile(
          name: 'bad.csv',
          bytes: Uint8List.fromList([1]),
          mimeType: 'text/csv',
        );
      }

      await tester.pumpWidget(buildApp(api: api, picker: picker));
      await tester.pumpAndSettle();
      await tapKey(tester, 'upload_inventory_button');
      expect(find.byKey(const Key('inventory_import_error')), findsOneWidget);
      expect(find.text('Import failed: bad file'), findsOneWidget);
    });
  });

  group('PartnerInventoryItemModel validation', () {
    test('validates required fields and rate combinations', () {
      const empty = PartnerInventoryItemModel();
      final errors = empty.validate();
      expect(errors.keys, containsAll([
        'categoryId',
        'itemName',
        'unit',
        'quantity',
        'rentalRate',
        'photoUrl',
      ]));

      const both = PartnerInventoryItemModel(
        categoryId: 'cat_1',
        itemName: 'Light',
        unit: 'piece',
        quantity: 2,
        rateType: 'both',
        rentalRate: 500,
        photoUrl: 'https://img.test/a.jpg',
      );
      final bothErrors = both.validate();
      expect(bothErrors.keys, ['oneTimeRate']);

      const valid = PartnerInventoryItemModel(
        categoryId: 'cat_1',
        itemName: 'Light',
        unit: 'piece',
        quantity: 2,
        rateType: 'both',
        rentalRate: 500,
        oneTimeRate: 900,
        photoUrl: 'https://img.test/a.jpg',
      );
      expect(valid.validate(), isEmpty);
      expect(valid.displayRate, contains('500'));
      expect(valid.displayRate, contains('900'));
    });

    test('parses VL-01 fields and import results from maps', () {
      final item = PartnerInventoryItemModel.fromMap({
        'itemId': 'inv_9',
        'categoryId': 'cat_1',
        'itemName': 'Chair',
        'unit': 'piece',
        'quantity': '50',
        'rateType': 'rental',
        'rentalRate': '25.5',
        'manpowerIncluded': 'yes',
        'transportIncludedKm': 15,
        'stagesIncluded': ['load-in', 'strike'],
        'photoUrl': 'https://img.test/chair.jpg',
      });
      expect(item.quantity, 50);
      expect(item.rentalRate, 25.5);
      expect(item.manpowerIncluded, isTrue);
      expect(item.transportIncludedKm, 15);
      expect(item.stagesIncluded, 'load-in, strike');

      final result = InventoryImportResultModel.fromMap({
        'preview': true,
        'rows': [
          {'row': 3, 'itemName': 'Chair', 'status': 'error', 'message': 'Photo URL is required'},
        ],
        'errors': [
          {'row': 3, 'field': 'photoUrl', 'message': 'Photo URL is required'},
        ],
      });
      expect(result.hasErrors, isTrue);
      expect(result.errors.single.row, 3);
      expect(result.rows.single.hasError, isTrue);
    });
  });
}
