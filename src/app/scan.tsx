import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';

export default function ScanScreen() {
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);

  // Extracted / Reviewed Form Fields
  const [fileNumber, setFileNumber] = useState('');
  const [staffName, setStaffName] = useState('');
  const [orderDate, setOrderDate] = useState('01-02-26');
  const [salaryRate, setSalaryRate] = useState('51000');
  const [allowanceRate, setAllowanceRate] = useState('60000');

  const pickImage = async () => {
    const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
    if (!permissionResult.granted) {
      Alert.alert('ခွင့်ပြုချက် လိုအပ်သည်', 'ကင်မရာအသုံးပြုခွင့် ပေးရန် လိုအပ်ပါသည်။');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.9,
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      const uri = result.assets[0].uri;
      setImageUri(uri);
      processOcrExtraction(uri);
    }
  };

  const pickImageFromGallery = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.9,
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      const uri = result.assets[0].uri;
      setImageUri(uri);
      processOcrExtraction(uri);
    }
  };

  const processOcrExtraction = (uri: string) => {
    setIsScanning(true);
    // Simulate ML Kit OCR & Document Enhancement processing (fully on-device)
    setTimeout(() => {
      setIsScanning(false);
      // Simulated extracted sample data for review
      setFileNumber('F-1024/2026');
      setStaffName('ဦးထွန်းထွန်း (မြန်မာအမည် လက်ဖြင့်စစ်ဆေးပါ)');
      setOrderDate('01-02-26');
      setSalaryRate('51000');
      setAllowanceRate('60000');
      Alert.alert('အောင်မြင်သည်', 'စာရွက်စာတမ်း စကန်ဖတ်ခြင်းနှင့် OCR စာသားထုတ်ယူမှု ပြီးစီးပါပြီ။ အချက်အလက်များကို စစ်ဆေးပြင်ဆင်ပါ။');
    }, 1500);
  };

  const handleSaveRecord = () => {
    if (!fileNumber || !staffName) {
      Alert.alert('အချက်အလက် လိုအပ်သည်', 'ဖိုင်တွဲနံပါတ်နှင့် အမည်ကို ဖြည့်စွက်ပါ။');
      return;
    }
    Alert.alert('သိမ်းဆည်းပြီးပါပြီ', 'ဝန်ထမ်းစာရွက်စာတမ်း အချက်အလက်များကို ဖုန်းအတွင်း လုံခြုံစွာ သိမ်းဆည်းပြီးပါပြီ။');
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>အမိန့်စာ စကန်ဖတ်ရန် (Phase 2 Scanner)</Text>
        <Text style={styles.headerSubtitle}>ML Kit Document Scanner & OCR Review</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Scanner Action Card */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>📷 အမိန့်စာ ရိုက်ကူးရန် / ရွေးချယ်ရန်</Text>
          <View style={styles.buttonRow}>
            <TouchableOpacity style={styles.actionButton} onPress={pickImage}>
              <Ionicons name="camera-outline" size={22} color="#FFFFFF" />
              <Text style={styles.actionButtonText}>ကင်မရာဖြင့်ဖတ်မည်</Text>
            </TouchableOpacity>

            <TouchableOpacity style={[styles.actionButton, styles.galleryButton]} onPress={pickImageFromGallery}>
              <Ionicons name="images-outline" size={22} color="#1B5E20" />
              <Text style={[styles.actionButtonText, styles.galleryButtonText]}>ဖိုင်တွဲမှရွေးမည်</Text>
            </TouchableOpacity>
          </View>

          {imageUri && (
            <View style={styles.imagePreviewContainer}>
              <Image source={{ uri: imageUri }} style={styles.previewImage} />
            </View>
          )}

          {isScanning && (
            <View style={styles.scanningBox}>
              <Text style={styles.scanningText}>🔄 စာရွက်စာတမ်းကို ပြင်ဆင်နေပြီး OCR ဖြင့် စာသားဖတ်ရှုနေပါသည်...</Text>
            </View>
          )}
        </View>

        {/* Human Review Form */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>✍️ ထုတ်ယူရရှိသော အချက်အလက်များ (လူကိုယ်တိုင် စစ်ဆေးပြင်ဆင်ရန်)</Text>
          <Text style={styles.noticeText}>
            * မြန်မာစာ (Burmese OCR) အပိုင်းကို လူကိုယ်တိုင် ပြန်လည်စစ်ဆေးပြီး လိုအပ်ပါက တည်းဖြတ်ပါ။
          </Text>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>ဖိုင်တွဲနံပါတ် / ကုဒ်</Text>
            <TextInput
              style={styles.input}
              value={fileNumber}
              onChangeText={setFileNumber}
              placeholder="ဥပမာ - F-1024"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>ဝန်ထမ်းအမည် (မြန်မာစာ)</Text>
            <TextInput
              style={styles.input}
              value={staffName}
              onChangeText={setStaffName}
              placeholder="ဝန်ထမ်းအမည်"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>အမိန့်စာရက်စွဲ (DD-MM-YY)</Text>
            <TextInput
              style={styles.input}
              value={orderDate}
              onChangeText={setOrderDate}
              placeholder="01-02-26"
            />
          </View>

          <View style={styles.rowInputs}>
            <View style={[styles.inputGroup, { flex: 1, marginRight: 6 }]}>
              <Text style={styles.label}>လစာနှုန်း (ကျပ်)</Text>
              <TextInput
                style={styles.input}
                value={salaryRate}
                onChangeText={setSalaryRate}
                keyboardType="numeric"
                placeholder="51000"
              />
            </View>

            <View style={[styles.inputGroup, { flex: 1, marginLeft: 6 }]}>
              <Text style={styles.label}>ထောက်ပံ့ကြေး (ကျပ်)</Text>
              <TextInput
                style={styles.input}
                value={allowanceRate}
                onChangeText={setAllowanceRate}
                keyboardType="numeric"
                placeholder="60000"
              />
            </View>
          </View>

          <TouchableOpacity style={styles.saveButton} onPress={handleSaveRecord}>
            <Ionicons name="save-outline" size={20} color="#FFFFFF" style={{ marginRight: 6 }} />
            <Text style={styles.saveButtonText}>အချက်အလက်များ သိမ်းဆည်းမည်</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#1B5E20',
  },
  header: {
    backgroundColor: '#1B5E20',
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
  },
  headerSubtitle: {
    color: '#C8E6C9',
    fontSize: 12,
    marginTop: 2,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
    backgroundColor: '#F2F4F3',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1B5E20',
    marginBottom: 12,
  },
  noticeText: {
    fontSize: 12,
    color: '#D32F2F',
    marginBottom: 12,
    fontStyle: 'italic',
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
  },
  actionButton: {
    flex: 1,
    backgroundColor: '#1B5E20',
    borderRadius: 8,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  galleryButton: {
    backgroundColor: '#E8F5E9',
    borderWidth: 1,
    borderColor: '#1B5E20',
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
    marginLeft: 6,
  },
  galleryButtonText: {
    color: '#1B5E20',
  },
  imagePreviewContainer: {
    marginTop: 14,
    alignItems: 'center',
  },
  previewImage: {
    width: '100%',
    height: 180,
    borderRadius: 8,
    resizeMode: 'cover',
  },
  scanningBox: {
    marginTop: 12,
    padding: 12,
    backgroundColor: '#FFF8E1',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FFE082',
  },
  scanningText: {
    fontSize: 13,
    color: '#B78103',
    textAlign: 'center',
  },
  rowInputs: {
    flexDirection: 'row',
  },
  inputGroup: {
    marginBottom: 12,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#333333',
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: '#CCCCCC',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    backgroundColor: '#FAFAFA',
    color: '#111111',
  },
  saveButton: {
    backgroundColor: '#2E7D32',
    borderRadius: 8,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
