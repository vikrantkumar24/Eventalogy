import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';

/// A file selected by the user, kept in memory so it can be sent as a
/// multipart upload or retried without re-opening the picker.
class PickedUploadFile {
  final String name;
  final Uint8List bytes;
  final String mimeType;

  const PickedUploadFile({
    required this.name,
    required this.bytes,
    required this.mimeType,
  });

  int get sizeBytes => bytes.length;

  double get sizeMb => sizeBytes / (1024 * 1024);
}

class FilePickException implements Exception {
  final String message;

  const FilePickException(this.message);

  @override
  String toString() => message;
}

typedef UploadFilePicker =
    Future<PickedUploadFile?> Function({
      List<String>? allowedExtensions,
      int? maxBytes,
    });

/// Opens the native / browser file picker and returns the selected file bytes.
/// Returns null when the user cancels. Throws [FilePickException] with a
/// readable message when the file is larger than [maxBytes].
Future<PickedUploadFile?> pickUploadFile({
  List<String>? allowedExtensions,
  int? maxBytes,
}) async {
  final PlatformFile? picked = await FilePicker.pickFile(
    dialogTitle: 'Select file',
    type: (allowedExtensions == null || allowedExtensions.isEmpty)
        ? FileType.any
        : FileType.custom,
    allowedExtensions: allowedExtensions,
  );
  if (picked == null) return null;

  final declaredLength = picked.lengthSync();
  if (maxBytes != null && declaredLength != null && declaredLength > maxBytes) {
    throw FilePickException(
      '${picked.name} is ${_formatMb(declaredLength)}. Maximum size is ${_formatMb(maxBytes)}.',
    );
  }

  final bytes = await picked.readAsBytes();
  if (maxBytes != null && bytes.length > maxBytes) {
    throw FilePickException(
      '${picked.name} is ${_formatMb(bytes.length)}. Maximum size is ${_formatMb(maxBytes)}.',
    );
  }

  final ext = (picked.extension ?? '').toLowerCase();
  return PickedUploadFile(
    name: picked.name,
    bytes: bytes,
    mimeType: mimeTypeForExtension(ext),
  );
}

/// Opens the platform save dialog and writes [bytes] to the chosen location.
/// Returns true when the user saved the file, false when cancelled or when the
/// platform save dialog is unavailable.
Future<bool> saveBytesToFile({
  required String fileName,
  required Uint8List bytes,
  required String mimeType,
}) async {
  try {
    final uri = await FilePicker.saveFile(
      fileName: fileName,
      bytes: bytes,
      mimeType: mimeType,
      dialogTitle: 'Save $fileName',
    );
    return uri != null;
  } catch (_) {
    return false;
  }
}

String mimeTypeForExtension(String extension) {
  switch (extension.toLowerCase()) {
    case 'pdf':
      return 'application/pdf';
    case 'csv':
      return 'text/csv';
    case 'xlsx':
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    case 'xls':
      return 'application/vnd.ms-excel';
    case 'ppt':
      return 'application/vnd.ms-powerpoint';
    case 'pptx':
      return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    default:
      return 'application/octet-stream';
  }
}

String _formatMb(int bytes) {
  final mb = bytes / (1024 * 1024);
  if (mb >= 1) return '${mb.toStringAsFixed(1)} MB';
  final kb = bytes / 1024;
  return '${kb.toStringAsFixed(0)} KB';
}
