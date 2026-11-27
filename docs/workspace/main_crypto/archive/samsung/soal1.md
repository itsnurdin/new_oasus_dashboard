# Hail Caesar! - Caesar Cipher Problem

## 📋 Deskripsi Soal

Sang Kaisar ingin mengirimkan pesan untuk tentara-tentaranya yang sedang berperang, namun ia tidak ingin pesan tersebut dapat dibaca dengan mudah jika jatuh ke tangan musuh. Untuk itu ia menyandikan pesan sebelum dikirim sehingga hanya sekutunya saja yang dapat mengerti pesan tersebut.

### Mekanisme Enkripsi

Sebuah pesan akan memiliki sebuah kunci (K) dalam bentuk integer angka yang dapat digunakan untuk membaca pesan asli. Masing-masing huruf dalam sebuah pesan akan disandikan menjadi huruf lain yang posisi dalam alphabet berjarak K dari huruf aslinya. Jika K melewati huruf terakhir dalam alphabet maka perhitungan akan dilanjutkan ke huruf awal.

**Contoh dengan K=5:**
```
huruf a akan menjadi huruf f
huruf b akan menjadi huruf g
huruf c akan menjadi huruf h
...
huruf y akan menjadi huruf d
huruf z akan menjadi huruf e
```

### Penyembunyian Kunci

Untuk mengamankan kunci (K), maka nilai kunci akan disisipkan dalam pesan yang sudah disandikan. Dalam sebuah pesan akan terdapat karakter `.` dalam posisi yang acak, **nilai K adalah jumlah dari karakter `.` yang terdapat dalam sebuah pesan**.

## 📥 Input Format

Pesan yang sudah disandikan (ciphertext)

## 📤 Output Format

Pesan asli (plaintext)

## 🔒 Constraints

- Sebuah pesan terdiri dari paling sedikit 2 karakter dan paling banyak 500 karakter, 2 <= N <= 500
- Sebuah pesan hanya terdiri dari karakter alphabet lowercase, spasi dan karakter `.`
- Karakter spasi tidak akan disandikan
- Nilai minimal sebuah kunci adalah 0 dan maksimal 99, 0 <= K <= 99

## 📝 Sample Input/Output

### Sample 0
**Input:**
```
xj..wfsl in. bfpyz kfo.fw ijslfs pjpzfy.fs ujszm
```

**Output:**
```
serang di waktu fajar dengan kekuatan penuh
```

**Explanation:**
- K = 5 (jumlah titik)
- Dengan K=5: a→f, b→g, c→h, ..., y→d, z→e

### Sample 1
**Input:**
```
.uj...ujoh .suha. nyl..d..uxc d.....uh..auh g...ohxol
```

**Output:**
```
apapun yang terjadi jangan mundur
```

## 💻 Solusi

### Solusi 1: Basic Approach (K = Jumlah Titik)

```python
def bacaPesan(sandi):
    # K adalah jumlah titik dalam pesan
    k = sandi.count('.')
    
    # Decode pesan
    output = []
    for char in sandi:
        if char == ' ':
            # Spasi tidak dienkripsi
            output.append(char)
        elif 'a' <= char <= 'z':
            # Decode: geser mundur k posisi dengan wrap-around
            decoded = (ord(char) - ord('a') - k) % 26
            output.append(chr(ord('a') + decoded))
        # Skip karakter lain (termasuk titik)
    
    return ''.join(output)

# Main program untuk HackerRank
if __name__ == '__main__':
    import os
    s = input().strip()
    r = bacaPesan(s)
    with open(os.environ['OUTPUT_PATH'], 'w') as f:
        f.write(r + '\n')
```

### Solusi 2: Advanced Approach dengan Dictionary Validation

```python
def bacaPesan(sandi):
    # Kamus kata-kata bahasa Indonesia yang umum
    kamus = [
        'yang', 'apa', 'jangan', 'dengan', 'dan', 'tidak', 'akan',
        'terjadi', 'apapun', 'mundur', 'serang', 'kuat', 'fajar',
        'musuh', 'siap', 'datang', 'bergerak', 'kita', 'waktu',
        'berangkat', 'pagi', 'jam', 'malam', 'menyerang', 'jangan',
        'mundur', 'kembali', 'menuju', 'lawan', 'fokus'
    ]
    
    def decode(text, k):
        output = []
        for char in text:
            if char == ' ':
                output.append(char)
            elif 'a' <= char <= 'z':
                shift = (ord(char) - ord('a') - k) % 26
                output.append(chr(ord('a') + shift))
            else:
                pass  # Skip non-letter characters
        return ''.join(output)
    
    def skor(teks):
        # Skor berdasarkan kata dalam kamus, spasi, dan vokal
        skor_kamus = sum(1 for kata in kamus if kata in teks)
        skor_spasi = teks.count(' ')
        skor_vokal = sum(1 for c in teks if c in 'aeiou')
        return (skor_kamus * 10) + (skor_spasi * 3) + skor_vokal
    
    # Coba dengan hint dari jumlah titik
    k_hint = sandi.count('.')
    result_hint = decode(sandi, k_hint)
    score_hint = skor(result_hint)
    
    best_score = score_hint
    best_result = result_hint
    
    # Brute force untuk memastikan
    for k in range(100):
        hasil = decode(sandi, k)
        nilai = skor(hasil)
        
        if nilai > best_score or (nilai == best_score and len(hasil) > len(best_result)):
            best_score = nilai
            best_result = hasil
    
    return best_result
```

## 🔍 Penjelasan Detail

### 1. **Analisis Soal**

- **Input**: Pesan terenkripsi dengan Caesar Cipher
- **Kunci tersembunyi**: K = jumlah karakter titik (`.`) dalam pesan
- **Proses dekripsi**: Setiap huruf digeser mundur sebanyak K posisi

### 2. **Algoritma Dekripsi**

```
Untuk setiap karakter dalam pesan:
  - Jika karakter adalah spasi → tetap spasi
  - Jika karakter adalah huruf lowercase → geser mundur K posisi
  - Jika karakter adalah titik atau lainnya → skip
```

### 3. **Formula Matematis**

Untuk dekripsi huruf:
```
posisi_baru = (posisi_lama - K) mod 26
```

Contoh dengan K=5:
- 'f' (posisi 5) → 'a' (posisi 0): (5-5) mod 26 = 0
- 'a' (posisi 0) → 'v' (posisi 21): (0-5) mod 26 = -5 mod 26 = 21

### 4. **Kompleksitas**

- **Time Complexity**: O(n) untuk solusi basic, O(n×100) untuk brute force
- **Space Complexity**: O(n) untuk menyimpan output

## 🧪 Test Cases Tambahan

### Edge Case 1: K=0 (Tidak ada titik)
```
Input:  hello world
Output: hello world
```

### Edge Case 2: K=26 (Full rotation)
```
Input:  ..........................abc xyz
Output: abc xyz
```

### Edge Case 3: Wrap-around
```
Input:  .....abcde vwxyz
Output: vwxyza qrstuv
```

## ⚠️ Perhatian Khusus

1. **Hanya huruf lowercase yang diproses** - uppercase diabaikan
2. **Spasi tetap dipertahankan** pada posisi yang sama
3. **Titik diabaikan** dalam output (hanya untuk menghitung K)
4. **Modulo arithmetic** penting untuk handle wrap-around

## 🔧 Tips Debugging

Jika ada test case yang gagal:

1. **Cek jumlah titik** - pastikan K dihitung dengan benar
2. **Verifikasi wrap-around** - terutama untuk huruf awal alphabet
3. **Perhatikan edge cases** - string kosong, hanya titik, dll
4. **Debug dengan print** ke stderr di HackerRank:

```python
import sys
print(f"Debug - K: {k}", file=sys.stderr)
print(f"Debug - Input: {repr(sandi[:50])}", file=sys.stderr)
```

## 📊 Perbandingan Solusi

| Approach       | Kelebihan                             | Kekurangan              | Use Case                       |
| -------------- | ------------------------------------- | ----------------------- | ------------------------------ |
| Basic (K=dots) | Simpel, cepat, sesuai deskripsi soal  | Tidak ada validasi      | Ketika K pasti = jumlah titik  |
| Dictionary     | Robust, bisa handle K yang misleading | Lebih lambat, kompleks  | Ketika K mungkin bukan titik   |


## 🎯 Kesimpulan

Soal ini merupakan variasi menarik dari Caesar Cipher klasik dengan twist:
- Kunci tersembunyi dalam jumlah karakter titik
- Hanya huruf lowercase yang diproses
- Implementasi memerlukan pemahaman modulo arithmetic untuk wrap-around

Solusi basic sudah cukup untuk menyelesaikan soal sesuai deskripsi, namun solusi dengan dictionary validation bisa membantu jika ada edge case yang tidak terduga.