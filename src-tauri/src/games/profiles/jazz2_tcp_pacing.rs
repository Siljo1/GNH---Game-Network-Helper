//! Preserve Jazz2's initial TCP record delivery cadence. Its old client can
//! leave a complete 0x13 buffered when 0x10 and 0x13 arrive in the same read,
//! then wait forever for another TCP arrival while the server sends only UDP.
//! https://wine-assembly.berrry.app/docs/re-notes/jazz2-demo.html
//! Pace initial control records only; bulk downloads and gameplay stay fast.

use super::{invalid, Pending, HIGH_WATER};
use std::collections::VecDeque;
use std::io::{self, Write};
use std::time::{Duration, Instant};

const CONTROL_GAP: Duration = Duration::from_millis(200);
struct Chunk { data: Pending, control: bool, started: bool }

pub(super) struct NativeTcpOutput {
    chunks: VecDeque<Chunk>,
    records: Vec<u8>,
    framing: bool,
    length: usize,
    last_write: Option<Instant>,
    last_control: bool,
}

impl NativeTcpOutput {
    pub(super) fn new(join: bool) -> Self {
        Self { chunks: VecDeque::new(), records: Vec::new(), framing: join,
            length: 0, last_write: None, last_control: false }
    }
    pub(super) fn len(&self) -> usize { self.length }
    pub(super) fn is_empty(&self) -> bool { self.length == 0 }
    fn queue(&mut self, bytes: &[u8], control: bool) -> io::Result<()> {
        if bytes.is_empty() { return Ok(()); }
        if !control {
            if let Some(last) = self.chunks.back_mut().filter(|last| !last.control) {
                return last.data.append(bytes);
            }
        }
        let mut data = Pending::default(); data.append(bytes)?;
        self.chunks.push_back(Chunk { data, control, started: false }); Ok(())
    }
    pub(super) fn append(&mut self, bytes: &[u8]) -> io::Result<()> {
        if bytes.len() > HIGH_WATER * 2 - self.length {
            return Err(invalid("Jazz2 native TCP backlog exceeded 2 MiB."));
        }
        self.length += bytes.len();
        if !self.framing { return self.queue(bytes, false); }
        self.records.extend_from_slice(bytes);
        loop {
            if self.records.len() < 2 { break; }
            let length = self.records[0] as usize;
            if length < 2 {
                // Unknown/extended framing: pass the bytes through unchanged.
                self.framing = false; break;
            }
            if self.records.len() < length { break; }
            let record: Vec<u8> = self.records.drain(..length).collect();
            let id = record[1];
            self.queue(&record, matches!(id, 0x10 | 0x11 | 0x12 | 0x13))?;
            if id == 0x13 { self.framing = false; break; }
        }
        if !self.framing {
            let rest = std::mem::take(&mut self.records); self.queue(&rest, false)?;
        }
        Ok(())
    }
    pub(super) fn finish(&mut self) -> io::Result<()> {
        self.framing = false;
        let rest = std::mem::take(&mut self.records); self.queue(&rest, false)
    }
    pub(super) fn flush<W: Write>(&mut self, stream: &mut W, now: Instant) -> io::Result<usize> {
        let Some(front) = self.chunks.front_mut() else { return Ok(0); };
        if !front.started && (front.control || self.last_control)
            && self.last_write.is_some_and(|last| now.duration_since(last) < CONTROL_GAP) {
            return Ok(0);
        }
        let written = front.data.flush(stream)?;
        self.length -= written;
        if written > 0 {
            front.started = true;
            self.last_write = Some(now);
            self.last_control = front.control;
        }
        if front.data.0.is_empty() { self.chunks.pop_front(); }
        Ok(written)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn coalesced_initial_records_are_delivered_on_separate_client_reads() {
        let mut output = NativeTcpOutput::new(true);
        let bytes = [4,0x10,1,2,3,0x12,0,2,0x13];
        // Native records and GNH frame/TCP read boundaries are independent.
        output.append(&bytes[..1]).unwrap(); output.append(&bytes[1..7]).unwrap();
        output.append(&bytes[7..]).unwrap();
        let now = Instant::now(); let mut delivered = Vec::new();
        assert_eq!(output.flush(&mut delivered,now).unwrap(),4);
        assert_eq!(delivered,&bytes[..4]);
        assert_eq!(output.flush(&mut delivered,now+Duration::from_millis(199)).unwrap(),0);
        assert_eq!(output.flush(&mut delivered,now+CONTROL_GAP).unwrap(),3);
        assert_eq!(output.flush(&mut delivered,now+CONTROL_GAP*2).unwrap(),2);
        assert_eq!(delivered,bytes); assert!(output.is_empty());
    }
    #[test]
    fn gameplay_and_file_data_are_not_paced_per_record() {
        let now = Instant::now(); let mut output = NativeTcpOutput::new(true);
        output.append(&[3,0x14,1,3,0x14,2,2,0x13,3,0x1b,0]).unwrap();
        let mut delivered = Vec::new();
        assert_eq!(output.flush(&mut delivered,now).unwrap(),6);
        assert_eq!(output.flush(&mut delivered,now).unwrap(),0);
        assert_eq!(output.flush(&mut delivered,now+CONTROL_GAP).unwrap(),2);
        assert_eq!(output.flush(&mut delivered,now+CONTROL_GAP*2).unwrap(),3);
        output.append(b"opaque subsequent gameplay").unwrap();
        assert_eq!(output.flush(&mut delivered,now+CONTROL_GAP*2).unwrap(),26);
        let mut host = NativeTcpOutput::new(false); host.append(&[2,0x10,2,0x13]).unwrap();
        assert_eq!(host.flush(&mut Vec::new(),now).unwrap(),4);
    }
    #[test]
    fn eof_and_unknown_framing_preserve_every_byte() {
        for bytes in [&[4u8,0x10,1][..], &[0,0xff,1,2][..]] {
            let mut output = NativeTcpOutput::new(true); output.append(bytes).unwrap();
            output.finish().unwrap(); let mut actual=Vec::new();
            output.flush(&mut actual,Instant::now()).unwrap(); assert_eq!(actual,bytes);
        }
    }
}
