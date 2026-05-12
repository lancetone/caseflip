import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import 'dart:convert';

/// 添加买入记录页面
class AddRecordScreen extends StatefulWidget {
  final String backendUrl;

  const AddRecordScreen({super.key, required this.backendUrl});

  @override
  State<AddRecordScreen> createState() => _AddRecordScreenState();
}

class _AddRecordScreenState extends State<AddRecordScreen> {
  final _formKey = GlobalKey<FormState>();
  final _nameController = TextEditingController();
  final _priceController = TextEditingController();
  final _countController = TextEditingController();
  final _noteController = TextEditingController();

  DateTime _buyDate = DateTime.now();
  bool _submitting = false;

  @override
  void dispose() {
    _nameController.dispose();
    _priceController.dispose();
    _countController.dispose();
    _noteController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() => _submitting = true);

    try {
      final resp = await http.post(
        Uri.parse('${widget.backendUrl}/api/records'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'case_name': _nameController.text.trim(),
          'buy_price': double.parse(_priceController.text.trim()),
          'buy_count': int.parse(_countController.text.trim()),
          'buy_date': _buyDate.toIso8601String().split('T')[0],
          'note': _noteController.text.trim(),
        }),
      ).timeout(const Duration(seconds: 10));

      if (resp.statusCode == 200) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('添加成功'), backgroundColor: Colors.green),
          );
          Navigator.pop(context, true);
        }
      } else {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text('添加失败: ${resp.statusCode}'), backgroundColor: Colors.red),
          );
        }
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('网络错误: $e'), backgroundColor: Colors.red),
        );
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _pickDate() async {
    final date = await showDatePicker(
      context: context,
      initialDate: _buyDate,
      firstDate: DateTime(2020),
      lastDate: DateTime.now(),
    );
    if (date != null) {
      setState(() => _buyDate = date);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('添加买入记录'),
      ),
      body: Form(
        key: _formKey,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            // 箱子名称
            TextFormField(
              controller: _nameController,
              decoration: const InputDecoration(
                labelText: '箱子名称',
                hintText: '例如: 武器箱/胶囊名称',
                prefixIcon: Icon(Icons.inventory_2_outlined),
              ),
              textCapitalization: TextCapitalization.words,
              validator: (v) => v == null || v.trim().isEmpty ? '请输入箱子名称' : null,
            ),
            const SizedBox(height: 16),

            // 买入价格
            TextFormField(
              controller: _priceController,
              decoration: const InputDecoration(
                labelText: '买入总价 (¥)',
                hintText: '0.00',
                prefixIcon: Icon(Icons.attach_money),
              ),
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              inputFormatters: [
                FilteringTextInputFormatter.allow(RegExp(r'^\d*\.?\d{0,2}')),
              ],
              validator: (v) {
                if (v == null || v.trim().isEmpty) return '请输入买入价格';
                final price = double.tryParse(v.trim());
                if (price == null || price <= 0) return '请输入有效价格';
                return null;
              },
            ),
            const SizedBox(height: 16),

            // 买入数量
            TextFormField(
              controller: _countController,
              decoration: const InputDecoration(
                labelText: '买入数量',
                hintText: '1',
                prefixIcon: Icon(Icons.numbers),
              ),
              keyboardType: TextInputType.number,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              validator: (v) {
                if (v == null || v.trim().isEmpty) return '请输入数量';
                final count = int.tryParse(v.trim());
                if (count == null || count <= 0) return '请输入有效数量';
                return null;
              },
            ),
            const SizedBox(height: 16),

            // 买入日期
            InkWell(
              onTap: _pickDate,
              child: InputDecorator(
                decoration: const InputDecoration(
                  labelText: '买入日期',
                  prefixIcon: Icon(Icons.calendar_today),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(_buyDate.toIso8601String().split('T')[0]),
                    const Icon(Icons.arrow_drop_down),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 16),

            // 备注
            TextFormField(
              controller: _noteController,
              decoration: const InputDecoration(
                labelText: '备注 (可选)',
                hintText: '例如: 从哪个平台买的',
                prefixIcon: Icon(Icons.note_outlined),
              ),
              maxLines: 2,
            ),
            const SizedBox(height: 24),

            // 提交按钮
            FilledButton(
              onPressed: _submitting ? null : _submit,
              child: _submitting
                  ? const SizedBox(
                      height: 20,
                      width: 20,
                      child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                    )
                  : const Text('保存记录'),
            ),

            const SizedBox(height: 12),
            // 提示
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: Colors.blue.withOpacity(0.1),
                borderRadius: BorderRadius.circular(8),
              ),
              child: const Row(
                children: [
                  Icon(Icons.info_outline, color: Colors.blue, size: 20),
                  SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      '买入后有7天冷却期，冷却结束后App会提示可以上架了',
                      style: TextStyle(fontSize: 12, color: Colors.blue),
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
}
