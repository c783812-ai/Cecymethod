import Link from "next/link";

export const metadata = { title: "Términos de uso · Cecy" };

export default function Terminos() {
  return (
    <div className="legal">
      <Link href="/" className="note">← Volver al inicio</Link>
      <h1>Términos de uso</h1>
      <p className="note">Última actualización: noviembre de 2026</p>
      <h2>De quién es este contenido</h2>
      <p>Todo lo que ves en cecymethod.com y en la app de pacientes es de Cecilia Rivera (Cecy Method): textos, planes de alimentación, recetas, guías, rutinas, videos, fotos, diseños, el logo y el código de la página.</p>
      <h2>Lo que sí puedes hacer</h2>
      <p>Usar tu plan, tus guías y tu rutina para ti. Compartir el enlace a la página.</p>
      <h2>Lo que no está permitido</h2>
      <p>Copiar, descargar para repartir, vender, publicar o adaptar el contenido o el diseño de esta página, en todo o en parte, sin mi permiso por escrito. Tampoco compartir tu plan, tus guías pagadas o tu acceso a la app con otras personas.</p>
      <h2>Tu plan es personal</h2>
      <p>Tu plan está hecho para ti, con tus datos. No sustituye una consulta médica. Si tienes algún síntoma o tomas medicamentos, avísame y consulta también a tu médico.</p>
      <h2>Contacto</h2>
      <p>Para pedir permiso o cualquier duda: cecilia.nutdxb@gmail.com.</p>
      <p className="note">© {new Date().getFullYear()} Cecy Method. Todos los derechos reservados.</p>
    </div>
  );
}
