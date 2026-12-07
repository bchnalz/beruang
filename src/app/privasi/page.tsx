import type { Metadata } from "next";
import { APP_NAME } from "@/config/app";

export const metadata: Metadata = { title: "Kebijakan privasi" };

/**
 * Public privacy page. Google asks for one before an OAuth app (the Drive
 * connection) can be published; it also tells staff what is kept.
 */
export default function PrivacyPage() {
  return (
    <main className="min-h-full bg-cream px-6 py-16">
      <article className="mx-auto max-w-[680px] space-y-5 text-[16px] leading-[1.65] text-ink">
        <h1 className="text-[32px] font-semibold leading-tight text-amethyst-strong">Kebijakan privasi {APP_NAME}</h1>
        <p>
          {APP_NAME} adalah aplikasi chat internal. Akun dibuat oleh admin organisasi; tidak ada pendaftaran umum.
        </p>
        <h2 className="pt-2 text-[20px] font-semibold">Data yang disimpan</h2>
        <ul className="list-disc space-y-1 pl-6">
          <li>Akun: username, nama, peran, dan kata sandi dalam bentuk hash.</li>
          <li>Pesan, reaksi, dan file yang dikirim di ruangan, beserta waktu dan pengirimnya.</li>
          <li>Log aktivitas admin (misalnya unduh, teruskan, hapus) untuk keamanan.</li>
        </ul>
        <h2 className="pt-2 text-[20px] font-semibold">Google Drive</h2>
        <p>
          Bila admin menghubungkan Google Drive, {APP_NAME} memakai izin <code>drive.file</code>: aplikasi hanya bisa
          membuat dan membaca file yang ia buat sendiri di folder {APP_NAME}, bukan file lain di Drive tersebut. File
          dipakai semata untuk menyimpan dan mengirim lampiran chat kepada anggota ruangan yang berhak. Data dari Google
          tidak dijual, tidak dipakai untuk iklan, dan tidak dibagikan ke pihak lain. Admin dapat memutus akses kapan saja
          dari halaman Admin atau dari pengaturan akun Google.
        </p>
        <h2 className="pt-2 text-[20px] font-semibold">Penghapusan</h2>
        <p>
          Pesan dan file yang dihapus di aplikasi ikut dihapus dari penyimpanan. Untuk permintaan lain, hubungi admin
          organisasi Anda.
        </p>
      </article>
    </main>
  );
}
